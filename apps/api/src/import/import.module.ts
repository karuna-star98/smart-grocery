import { BadRequestException, Body, Controller, Injectable, Module, Post, Req, ServiceUnavailableException, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccessService } from '../common/access.service';
import { JwtGuard } from '../common/jwt.guard';
import { CommitImportDto, ReceiptBodyDto } from '../common/dto';
import { InventoryModule } from '../inventory/inventory.module';
import { InventoryService } from '../inventory/inventory.service';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const upload = FileInterceptor('file', {
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, f, cb) => (ALLOWED.includes(f.mimetype) ? cb(null, true) : cb(new BadRequestException('Only JPG, PNG, WEBP or PDF receipts are allowed'), false)),
});

@Injectable()
export class ImportService {
  constructor(private access: AccessService, private inv: InventoryService) {}

  /** Sends the receipt to the FastAPI ingest service and returns parsed line items. */
  async parse(f: Express.Multer.File) {
    if (!f) throw new BadRequestException('Attach a receipt image in the "file" field');
    const fd = new FormData();
    const bytes = new Uint8Array(f.buffer.byteLength);
    bytes.set(f.buffer);
    fd.append('file', new Blob([bytes], { type: f.mimetype }), f.originalname);
    try {
      const r = await fetch(`${process.env.INGEST_URL}/ocr/receipt`, { method: 'POST', body: fd, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`ingest responded ${r.status}`);
      return (await r.json()) as { items: any[]; engine: string };
    } catch (e) {
      throw new ServiceUnavailableException('Receipt scanning is unavailable right now. You can still add items manually.');
    }
  }

  async commit(userId: string, dto: CommitImportDto) {
    await this.access.assertMember(userId, dto.householdId);
    for (const it of dto.items) {
      const item = await this.inv.upsertItem(dto.householdId, it.name, it.unit, { barcode: it.barcode, category: it.category });
      await this.inv.stockIn(item.id, it.qty, it.unit, { expiryAt: it.expiryAt ? new Date(it.expiryAt) : null, price: it.price, store: dto.store });
    }
    return { imported: dto.items.length };
  }
}

@ApiTags('import') @ApiBearerAuth()
@Controller('import') @UseGuards(JwtGuard)
export class ImportController {
  constructor(private svc: ImportService, private access: AccessService) {}

  /** Review-first flow: parse only, let the user fix lines, then POST /import/commit. */
  @Post('receipt/preview') @Throttle({ default: { limit: 15, ttl: 60_000 } }) @ApiConsumes('multipart/form-data') @UseInterceptors(upload)
  async preview(@Req() req, @UploadedFile() f: Express.Multer.File, @Body() dto: ReceiptBodyDto) {
    await this.access.assertMember(req.user.sub, dto.householdId);
    return this.svc.parse(f);
  }

  /** One-shot flow from the original spec: parse + create lots + price history. */
  @Post('receipt') @Throttle({ default: { limit: 15, ttl: 60_000 } }) @ApiConsumes('multipart/form-data') @UseInterceptors(upload)
  async receipt(@Req() req, @UploadedFile() f: Express.Multer.File, @Body() dto: ReceiptBodyDto) {
    await this.access.assertMember(req.user.sub, dto.householdId);
    const { items } = await this.svc.parse(f);
    return this.svc.commit(req.user.sub, { householdId: dto.householdId, store: dto.store, items });
  }

  @Post('commit') commit(@Req() req, @Body() dto: CommitImportDto) { return this.svc.commit(req.user.sub, dto); }
}

@Module({ imports: [InventoryModule], controllers: [ImportController], providers: [ImportService] })
export class ImportModule {}
