import type { SimContext } from "../../../types/SimContext";
import type { SimTask } from "../../../types/simtask";

export interface TaskProducer {

  produceTasks(simContext: SimContext): SimTask[];

}
