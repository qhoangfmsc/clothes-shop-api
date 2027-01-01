import { throwAppError } from '@common/exceptions/app.exception';
import { ESiteConfigErrorCode } from '@common/exceptions/error-codes';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PRICING_CONFIG_KEYS, SITE_CONFIG_KEY_TYPE, SiteConfigKey } from './site-config.constant';
import { SiteConfig } from './site-config.entity';
import { SITE_CONFIG_VALUE_VALIDATORS } from './site-config.validators';

@Injectable()
export class SiteConfigService {
  constructor(
    @InjectRepository(SiteConfig)
    private readonly siteConfigRepo: Repository<SiteConfig>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================
  // PUBLIC METHODS
  // ============================================

  async findOnePublic(key: SiteConfigKey) {
    const config = await this.siteConfigRepo.findOne({ where: { key } });
    return { data: config ?? null };
  }

  /** Giá trị thô của 1 key cho code BE đọc (null nếu chưa có dòng) */
  async findValue(key: SiteConfigKey): Promise<string | null> {
    const config = await this.siteConfigRepo.findOne({ where: { key }, select: ['value'] });
    return config?.value ?? null;
  }

  // ============================================
  // ADMIN METHODS
  // ============================================

  /** Danh sách tất cả key khả dụng (kể cả chưa được cấu hình) — để admin FE build form */
  listAvailableKeys() {
    const data = Object.values(SiteConfigKey).map((key) => ({
      key,
      type: SITE_CONFIG_KEY_TYPE[key],
    }));
    return { data };
  }

  async findAllAdmin() {
    const data = await this.siteConfigRepo.find({ order: { key: 'ASC' } });
    return { data, total: data.length };
  }

  /** Create-or-update theo key. Type luôn suy ra từ key, admin chỉ cần truyền value. */
  async upsert(key: string, value: string) {
    if (!Object.values(SiteConfigKey).includes(key as SiteConfigKey)) {
      throwAppError(ESiteConfigErrorCode.SITE_CONFIG_KEY_INVALID);
    }
    const type = SITE_CONFIG_KEY_TYPE[key as SiteConfigKey];
    const validated = SITE_CONFIG_VALUE_VALIDATORS[key as SiteConfigKey]?.(value) ?? value;

    // NOTE: intentionally NOT using repo.upsert() here — it issues a raw
    // INSERT ... ON CONFLICT and bypasses TypeORM entity lifecycle hooks,
    // so BaseEntity's @BeforeInsert() id generator never runs and inserting
    // a never-before-configured key fails with a NOT NULL violation on "id".
    let config = await this.siteConfigRepo.findOne({ where: { key: key as SiteConfigKey } });
    const previous = config?.value ?? null;
    if (config) {
      config.value = validated;
      config.type = type;
    } else {
      config = this.siteConfigRepo.create({ key: key as SiteConfigKey, type, value: validated });
    }

    const saved = await this.siteConfigRepo.manager.transaction(async (manager) => {
      const result = await manager.save(config);
      await this.recordPricingChange(result.key, previous, validated, manager);
      return result;
    });
    return { data: saved };
  }

  async delete(key: string) {
    const config = await this.siteConfigRepo.findOne({ where: { key: key as SiteConfigKey } });
    if (!config) {
      throwAppError(ESiteConfigErrorCode.SITE_CONFIG_NOT_FOUND);
    }
    const { key: removedKey, value } = config;
    await this.siteConfigRepo.manager.transaction(async (manager) => {
      await manager.remove(config);
      await this.recordPricingChange(removedKey, value, null, manager);
    });
    return { message: 'Site config deleted successfully' };
  }

  /** Chỉ key làm đổi số tiền khách trả (tỷ giá, phí ship) mới vào nhật ký */
  private async recordPricingChange(key: SiteConfigKey, from: string | null, to: string | null, manager: EntityManager) {
    if (!PRICING_CONFIG_KEYS.includes(key) || from === to) return;
    await this.auditService.record(
      { action: 'PRICING_CONFIG_CHANGED', targetType: 'site_config', targetId: key, metadata: { from, to } },
      manager,
    );
  }
}
