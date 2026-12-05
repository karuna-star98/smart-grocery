import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export const UNITS = ['PIECE', 'G', 'GRAM', 'KG', 'ML', 'L', 'TBSP', 'TSP', 'PACK'] as const;
const opt = IsOptional;

export class RegisterDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) @MaxLength(72) password!: string;
  @opt() @IsString() @MaxLength(80) name?: string;
}
export class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
}
export class NameDto { @IsString() @MinLength(1) @MaxLength(80) name!: string; }
export class InviteDto { @IsEmail() email!: string; }

export class CreateItemDto {
  @IsString() householdId!: string;
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsIn(UNITS) defaultUnit!: string;
  @opt() @IsString() barcode?: string;
  @opt() @IsString() category?: string;
  @opt() @IsString() preferredAisle?: string;
  @opt() @IsString() preferredStore?: string;
  @opt() @IsNumber() @Min(0) minQty?: number;
}
export class UpdateItemDto {
  @opt() @IsString() name?: string;
  @opt() @IsIn(UNITS) defaultUnit?: string;
  @opt() @IsString() barcode?: string;
  @opt() @IsString() category?: string;
  @opt() @IsString() preferredAisle?: string;
  @opt() @IsString() preferredStore?: string;
  @opt() @IsNumber() @Min(0) minQty?: number;
}
export class AddLotDto {
  @IsString() itemId!: string;
  @IsNumber() @Min(0.0001) qty!: number;
  @IsIn(UNITS) unit!: string;
  @opt() @IsDateString() expiryAt?: string;
  @opt() @IsString() notes?: string;
  @opt() @IsNumber() @Min(0) price?: number;
  @opt() @IsString() store?: string;
}
export class ConsumeDto {
  @IsString() lotId!: string;
  @IsNumber() @Min(0.0001) qty!: number;
}
export class ConsumeItemDto {
  @IsString() itemId!: string;
  @IsNumber() @Min(0.0001) qty!: number;
}
export class WasteDto { @IsString() lotId!: string; }

export class AddEntryDto {
  @opt() @IsString() itemId?: string;
  @opt() @IsString() @MaxLength(200) customText?: string;
  @opt() @IsNumber() @Min(0) qty?: number;
  @opt() @IsIn(UNITS) unit?: string;
  @opt() @IsString() source?: string;
  @opt() @IsDateString() neededBy?: string;
}
export class UpdateEntryDto {
  @opt() @IsNumber() @Min(0) qty?: number;
  @opt() @IsIn(UNITS) unit?: string;
  @opt() @IsString() customText?: string;
  @opt() @IsDateString() neededBy?: string;
}
export class CheckDto { @IsBoolean() checked!: boolean; }
export class ApplySuggestionsDto {
  @opt() @IsArray() @IsIn(['lowstock', 'predicted', 'expiry'], { each: true }) reasons?: string[];
}
export class CompleteShoppingDto {
  @opt() @IsString() store?: string;
  @opt() @IsNumber() @Min(0) @Max(365) defaultShelfLifeDays?: number;
}

export class IngredientDto {
  @opt() @IsString() itemId?: string;
  @IsString() @MinLength(1) name!: string;
  @IsNumber() @Min(0) qty!: number;
  @IsIn(UNITS) unit!: string;
}
export class RecipeDto {
  @IsString() householdId!: string;
  @IsString() @MinLength(1) @MaxLength(160) title!: string;
  @IsString() stepsMd!: string;
  @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => IngredientDto) ingredients!: IngredientDto[];
}

export class PriceDto {
  @IsNumber() @Min(0) price!: number;
  @opt() @IsString() store?: string;
  @opt() @IsString() currency?: string;
}

export class ImportItemDto {
  @IsString() @MinLength(1) name!: string;
  @IsNumber() @Min(0) qty!: number;
  @IsIn(UNITS) unit!: string;
  @opt() @IsNumber() @Min(0) price?: number;
  @opt() @IsDateString() expiryAt?: string;
  @opt() @IsString() barcode?: string;
  @opt() @IsString() category?: string;
}
export class CommitImportDto {
  @IsString() householdId!: string;
  @opt() @IsString() store?: string;
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => ImportItemDto) items!: ImportItemDto[];
}
export class ReceiptBodyDto {
  @IsString() householdId!: string;
  @opt() @IsString() store?: string;
}
