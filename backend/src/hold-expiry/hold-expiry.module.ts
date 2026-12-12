import { BullModule } from '@nestjs/bull';
import { Module, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import * as Bull from 'bull';
import { HoldExpiryProcessor } from './hold-expiry.processor.js';

@Module({
  imports: [BullModule.registerQueue({ name: 'hold-expiry' })],
  providers: [HoldExpiryProcessor],
})
export class HoldExpiryModule implements OnModuleInit {
  constructor(@InjectQueue('hold-expiry') private readonly queue: Bull.Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.add(
      {},
      {
        repeat: { every: 60_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }
}
