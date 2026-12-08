import { useCallback, useEffect, useState } from "react";

const emptyTraining = {
  matchCount: 0,
  playerShots: 0,
  playerSuccessRate: 0,
  playerFoulRate: 0,
  novaShots: 0,
  novaSuccessRate: 0,
  aiPowerByRange: {}
};

async function readJsonResponse(response, fallbackMessage) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || fallbackMessage);
  return result;
}

export default function usePoolTraining() {
  const [training, setTraining] = useState(emptyTraining);
  const [trainingError, setTrainingError] = useState("");
  const [trainingLoading, setTrainingLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/pool/training", { signal: controller.signal })
      .then((response) => readJsonResponse(response, "Could not load local pool training."))
      .then(setTraining)
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("Could not load local pool training:", error);
          setTrainingError("Local match learning is unavailable; this match will use the selected base difficulty.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTrainingLoading(false);
      });
    return () => controller.abort();
  }, []);

  const recordCompletedMatch = useCallback(async (match) => {
    const response = await fetch("/api/pool/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(match)
    });
    try {
      const result = await readJsonResponse(response, "Could not save this match for local training.");
      setTraining(result.training);
      setTrainingError("");
    } catch (error) {
      setTrainingError(error instanceof Error ? error.message : "Could not save local match training.");
      throw error;
    }
  }, []);

  return { training, trainingError, trainingLoading, recordCompletedMatch };
}
