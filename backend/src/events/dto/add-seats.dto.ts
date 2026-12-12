import { IsInt, IsString, IsNotEmpty, Min } from 'class-validator';

export class AddSeatsDto {
  @IsString()
  @IsNotEmpty()
  tierId: string;

  @IsInt()
  @Min(1)
  seats: number;
}
