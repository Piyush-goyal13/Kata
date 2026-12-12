import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsDateString,
  IsNumber,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';

export enum Category {
  CONCERT = 'CONCERT',
  CONFERENCE = 'CONFERENCE',
  SPORTS = 'SPORTS',
  THEATRE = 'THEATRE',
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

  @IsNumber()
  @Min(0)
  ticketPrice: number;

  @IsInt()
  @Min(0)
  seatsAvailable: number;
}
