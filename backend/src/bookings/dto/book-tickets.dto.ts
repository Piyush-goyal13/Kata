import { IsInt, IsString, IsNotEmpty, Min } from 'class-validator';

export class BookTicketsDto {
  @IsString()
  @IsNotEmpty()
  tierId: string;

  @IsInt()
  @Min(1)
  tickets: number;
}
