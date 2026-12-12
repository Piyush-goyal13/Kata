import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsDateString,
  IsOptional,
  IsArray,
  ValidateNested,
  IsNumber,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum Category {
  CONCERT = 'CONCERT',
  CONFERENCE = 'CONFERENCE',
  SPORTS = 'SPORTS',
  THEATRE = 'THEATRE',
}

export enum TierName {
  SILVER = 'SILVER',
  GOLD = 'GOLD',
  DIAMOND = 'DIAMOND',
}

export class SeatTierDto {
  @IsEnum(TierName)
  name: TierName;

  @IsNumber()
  @Min(0)
  price: number;

  @IsInt()
  @Min(1)
  totalSeats: number;
}

export class CreateEventDto {
  @IsString()
  @IsOptional()
  eventCode?: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  venue: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsEnum(Category)
  category: Category;

  @IsDateString()
  dateTime: Date;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SeatTierDto)
  tiers: SeatTierDto[];
}
