import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import type { EventRepository } from "@/src/domain/event/event.repository";
import { lockOwnedEvent } from "./lock-owned-event";
import type { PublishEventInput } from "./publish-event.dto";

export class PublishEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
  ) {}

  async execute(input: PublishEventInput): Promise<void> {
    await this.unitOfWork.run(async () => {
      const event = await lockOwnedEvent(this.events, input);
      event.publish();
      await this.events.save(event);
    });
  }
}
