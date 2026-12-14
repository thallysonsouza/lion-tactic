import { useTrainingSimulator } from "../../../context/TrainingSimulatorContext";

import TrainingPlayerSelection from "../player/TrainingPlayerSelection";

import TrainingConfiguration from "../configuration/TrainingConfiguration";

import TrainingFinalSkills from "../result/TrainingFinalSkills";

import "./TrainingSimulatorContent.css";

/* =========================================================
   COMPONENT
========================================================= */

function TrainingSimulatorContent() {
  const { selectedPlayer } = useTrainingSimulator();

  return (
    <main className="training-simulator-content">
      {/* ==================================================
          HEADER
      ================================================== */}

      <header className="training-simulator-content-header">
        <div>
          <small>TRAINING SIMULATOR</small>

          <h1>Player Training Analysis</h1>

          <p>
            Configure a training session and simulate your player's development.
          </p>
        </div>
      </header>

      {/* ==================================================
          PLAYER + CONFIGURATION
      ================================================== */}

      <section className="training-simulator-content-top">
        <TrainingPlayerSelection />

        <TrainingConfiguration />
      </section>

      {/* ==================================================
          FINAL SKILLS
      ================================================== */}

      <TrainingFinalSkills />
    </main>
  );
}

export default TrainingSimulatorContent;
