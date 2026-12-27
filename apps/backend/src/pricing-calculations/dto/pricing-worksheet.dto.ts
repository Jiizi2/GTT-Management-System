import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type { PricingCalculation, PricingCostMode } from "../pricing-calculations.types";

export class PricingRoomRatesDto {
  @ApiProperty({ example: 0, minimum: 0 })
  @IsNumber()
  @Min(0)
  quint!: number;

  @ApiProperty({ example: 1500, minimum: 0 })
  @IsNumber()
  @Min(0)
  quad!: number;

  @ApiProperty({ example: 1300, minimum: 0 })
  @IsNumber()
  @Min(0)
  triple!: number;

  @ApiProperty({ example: 1100, minimum: 0 })
  @IsNumber()
  @Min(0)
  double!: number;
}

export class PricingHotelDto {
  @ApiProperty({ example: "Makkah", minLength: 1, maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city!: string;

  @ApiProperty({ example: "SOFWAH TOWER", minLength: 1, maxLength: 160 })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 5, minimum: 0, maximum: 5 })
  @IsNumber()
  @Min(0)
  @Max(5)
  starRating!: number;

  @ApiProperty({ example: 4, minimum: 0 })
  @IsNumber()
  @Min(0)
  nights!: number;

  @ApiProperty({ type: PricingRoomRatesDto })
  @ValidateNested()
  @Type(() => PricingRoomRatesDto)
  roomRatesSar!: PricingRoomRatesDto;
}

export class PricingCostDto {
  @ApiProperty({ example: "Visa", minLength: 1, maxLength: 160 })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  label!: string;

  @ApiProperty({ example: 450, minimum: 0 })
  @IsNumber()
  @Min(0)
  amountSar!: number;

  @ApiProperty({ enum: ["perPax", "groupDividedByPax"], example: "perPax" })
  @IsIn(["perPax", "groupDividedByPax"])
  mode!: PricingCostMode;
}

export class PricingCalculationDto {
  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiProperty({ example: 10, minimum: 1 })
  @IsInt()
  @Min(1)
  totalPax!: number;

  @ApiProperty({ example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  tourLeaderCount!: number;

  @ApiProperty({ example: 8, minimum: 0 })
  @IsInt()
  @Min(0)
  programNights!: number;

  @ApiProperty({ example: 10, minimum: 0 })
  @IsInt()
  @Min(0)
  programDays!: number;

  @ApiProperty({ example: 3.75 })
  @IsNumber()
  @IsPositive()
  sarPerUsd!: number;

  @ApiProperty({ example: 18000 })
  @IsNumber()
  @IsPositive()
  idrPerUsd!: number;

  @ApiProperty({ example: 1000, minimum: 0 })
  @IsNumber()
  @Min(0)
  ticketUsd!: number;

  @ApiProperty({ example: "Saudia", maxLength: 120 })
  @IsString()
  @MaxLength(120)
  airline!: string;

  @ApiProperty({ type: [PricingHotelDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PricingHotelDto)
  hotels!: PricingHotelDto[];

  @ApiProperty({ type: [PricingCostDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingCostDto)
  costsSar!: PricingCostDto[];

  @ApiProperty({ example: 3000000, minimum: 0 })
  @IsNumber()
  @Min(0)
  feeMarketingIdr!: number;

  @ApiProperty({ example: 2000000, minimum: 0 })
  @IsNumber()
  @Min(0)
  marginIdr!: number;
}

export class CreatePricingWorksheetDto {
  @ApiProperty({ example: "paket-1-umrah-ichwan-muharram", minLength: 1, maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  code!: string;

  @ApiProperty({ example: "Paket 1 Umrah Ichwan Muharram", minLength: 1, maxLength: 180 })
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title!: string;

  @ApiPropertyOptional({
    example: "Worksheet internal dari file Excel.",
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiProperty({ type: PricingCalculationDto })
  @ValidateNested()
  @Type(() => PricingCalculationDto)
  calculation!: PricingCalculationDto;
}

export class UpdatePricingWorksheetDto {
  @ApiPropertyOptional({ example: "paket-1-umrah-ichwan-muharram", minLength: 1, maxLength: 120 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  code?: string;

  @ApiPropertyOptional({ example: "Paket 1 Umrah Ichwan Muharram", minLength: 1, maxLength: 180 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title?: string;

  @ApiPropertyOptional({
    example: "Worksheet internal dari file Excel.",
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ type: PricingCalculationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PricingCalculationDto)
  calculation?: PricingCalculationDto;
}

export class PricingWorksheetResponseDto {
  @ApiProperty({ example: "clpricingworksheet123" })
  id!: string;

  @ApiProperty({ example: "paket-1-umrah-ichwan-muharram" })
  code!: string;

  @ApiProperty({ example: "Paket 1 Umrah Ichwan Muharram" })
  title!: string;

  @ApiProperty({ example: "Worksheet internal dari file Excel." })
  notes!: string;

  @ApiProperty({ type: PricingCalculationDto })
  calculation!: PricingCalculation;

  @ApiProperty({ example: "2026-12-27T09:00:00.000Z" })
  createdAt!: string;

  @ApiProperty({ example: "2026-12-27T09:00:00.000Z" })
  updatedAt!: string;
}
