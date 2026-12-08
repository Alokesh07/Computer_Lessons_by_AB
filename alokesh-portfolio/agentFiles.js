export const editableAgentFiles = [
  "src/App.jsx",
  "src/main.jsx",
  "src/components/assistant/AgentAssistant.jsx",
  "src/components/shared/AmbientCanvas.jsx",
  "src/components/festivals/DiwaliWebapp.jsx",
  "src/components/festivals/FestivalArtwork.jsx",
  "src/components/festivals/FestivalOverlay.jsx",
  "src/components/festivals/ObservanceOverlay.jsx",
  "src/components/festivals/PatrioticOverlay.jsx",
  "src/components/portfolio/Portfolio.jsx",
  "src/data/profile.js",
  "src/assistant.css",
  "src/festival-themes.css",
  "src/hooks/useIndianFestivals.js",
  "src/hooks/useReveal.js",
  "src/styles.css"
];

const agentFileHints = [
  ["src/App.jsx", /\b(app|application|page|overlay|festival|theme|navigation|screen|section)\b/i],
  ["src/main.jsx", /\b(entry point|bootstrap|mount|root element)\b/i],
  ["src/components/assistant/AgentAssistant.jsx", /\b(nova|assistant|chat|agent|conversation|code proposal)\b/i],
  ["src/components/shared/AmbientCanvas.jsx", /\b(background|ambient|particle|canvas|backdrop)\b/i],
  ["src/components/festivals/DiwaliWebapp.jsx", /\b(diwali|deepavali|firework|cracker|diya)\b/i],
  ["src/components/festivals/FestivalArtwork.jsx", /\b(festival|artwork|motif|illustration|rangoli)\b/i],
  ["src/components/festivals/FestivalOverlay.jsx", /\b(festival|holiday|overlay|theme|greeting|celebration)\b/i],
  ["src/components/festivals/ObservanceOverlay.jsx", /\b(observance|quiet|reflection|good friday|muharram)\b/i],
  ["src/components/festivals/PatrioticOverlay.jsx", /\b(patriotic|national|independence|republic|netaji|tricolour|patriot)\b/i],
  ["src/components/portfolio/Portfolio.jsx", /\b(portfolio|navigation|hero|experience|timeline|project|skill|contact|section|layout)\b/i],
  ["src/data/profile.js", /\b(profile|experience|company|skill|project|education|contact|role|resume)\b/i],
  ["src/assistant.css", /\b(nova|assistant|chat|panel|launcher|conversation|accessibility|responsive)\b/i],
  ["src/festival-themes.css", /\b(festival|holiday|overlay|theme|responsive|mobile|colour|color|visual|style)\b/i],
  ["src/hooks/useIndianFestivals.js", /\b(calendar|festival date|upcoming event|event date|festival window)\b/i],
  ["src/hooks/useReveal.js", /\b(reveal|scroll animation|intersection|scroll effect)\b/i],
  ["src/styles.css", /\b(css|style|visual|design|layout|color|colour|theme|responsive|mobile|font|spacing|button|background)\b/i]
];

export function getRelevantAgentFiles(prompt) {
  const paths = new Set(["src/App.jsx", "src/components/portfolio/Portfolio.jsx", "src/styles.css"]);
  for (const [filePath, hint] of agentFileHints) {
    if (hint.test(prompt)) paths.add(filePath);
  }
  return [...paths].filter((filePath) => editableAgentFiles.includes(filePath)).slice(0, 8);
}
