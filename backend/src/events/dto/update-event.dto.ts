import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsDateString,
  IsNumber,
  IsInt,
  Min,
  IsOptional,
} from 'class-validator';
import { Category } from './create-event.dto.js';

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  eventCode?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  venue?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  city?: string;

  @IsOptional()
  @IsEnum(Category)
  category?: Category;

  @IsOptional()
  @IsDateString()
  dateTime?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ticketPrice?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  seatsAvailable?: number;
}
