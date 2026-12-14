// @ts-ignore - legacy JSX context is kept as JavaScript during migration.
import { TrainingSimulatorProvider } from "../../context/TrainingSimulatorContext";
// @ts-ignore - legacy JSX screen is kept as JavaScript during migration.
import TrainingSimulatorContent from "./simulator/TrainingSimulatorContent";

export function Training() {
  return (
    <TrainingSimulatorProvider>
      <TrainingSimulatorContent />
    </TrainingSimulatorProvider>
  );
}
