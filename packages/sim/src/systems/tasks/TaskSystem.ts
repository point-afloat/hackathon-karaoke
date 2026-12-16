import type { SimContext } from "../../types/SimContext";
import type { SimTask } from "../../types/simtask";
import type { TaskProducer } from "./TaskProducers/TaskProducer";

export class TaskSystem {

  private taskProducers: TaskProducer[] = [];


  addProducer(producer: TaskProducer) {
    this.taskProducers.push(producer);

  }

  listProducers() {

  }

  getTasks(ctx: SimContext): SimTask[] {
    const tasks: SimTask[] = [];

    for (const taskProducer of this.taskProducers) {
      tasks.push(...taskProducer.produceTasks(ctx));
    }

    return tasks;

  }
}

