import { profile } from "./profile.js";

const githubApiUrl = "https://api.github.com/users/Alokesh07/repos?sort=updated&per_page=100";
const githubCacheDurationMs = 6 * 60 * 60 * 1000;
const stopWords = new Set([
  "about", "after", "also", "and", "are", "can", "could", "does", "for", "from",
  "have", "how", "into", "like", "more", "what", "when", "where", "which", "who",
  "with", "would", "your", "tell", "show", "give", "find", "please", "there",
  "this", "that", "the", "his", "her", "their", "was", "were", "has", "had",
  "is", "on", "today"
]);
const querySynonyms = {
  experience: ["work", "career", "job", "employment"],
  project: ["repository", "repo", "built", "build"],
  skill: ["technology", "tech", "stack", "language"],
  education: ["degree", "university", "study", "school"],
  pool: ["game", "eight", "ball", "rules", "opponent"],
  contact: ["email", "linkedin", "reach"]
};
let githubCache = { fetchedAt: 0, documents: [] };
let githubRequest = null;

function tokenize(value) {
  return String(value)
    .toLowerCase()
    .match(/[a-z0-9+#.-]+/g)
    ?.map((token) => token.endsWith("ies")
      ? `${token.slice(0, -3)}y`
      : token.length > 4 && token.endsWith("s") && !token.endsWith("ss")
        ? token.slice(0, -1)
        : token)
    .filter((token) => token.length > 1 && !stopWords.has(token)) || [];
}

function expandQuery(query) {
  const terms = new Set(tokenize(query));
  for (const [term, synonyms] of Object.entries(querySynonyms)) {
    if (terms.has(term) || synonyms.some((synonym) => terms.has(synonym))) {
      terms.add(term);
      synonyms.forEach((synonym) => terms.add(synonym));
    }
  }
  return [...terms];
}

function makeDocument(title, content, source, url = "") {
  return { title, content, source, url };
}

function makeProfileDocuments() {
  const documents = [
    makeDocument(
      `${profile.name} — profile`,
      `${profile.name} is a ${profile.role} based in ${profile.location}. Current role: ${profile.currentRole}. ${profile.headline} ${profile.summary} ${profile.about}`,
      "Portfolio profile"
    ),
    makeDocument(
      "Skills and technologies",
      profile.skills.map((skill) => `${skill.name} (${skill.group})`).join("; "),
      "Portfolio profile"
    ),
    makeDocument(
      "Education",
      profile.education.map((education) =>
        `${education.course} at ${education.school}, ${education.dates}`
      ).join("; "),
      "Portfolio profile"
    ),
    makeDocument(
      "Projects",
      profile.projects.map((project) =>
        `${project.title}: ${project.description} ${project.detail} Technologies: ${project.stack.join(", ")}`
      ).join("\n"),
      "Portfolio profile"
    ),
    makeDocument(
      "Contact and professional links",
      `Email: ${profile.email}. LinkedIn profile: ${profile.linkedIn}. GitHub profile: https://github.com/Alokesh07`,
      "Portfolio profile"
    ),
    makeDocument(
      "Eight-ball pool game",
      "The leisure game is a browser-based eight-ball pool match against NOVA. It has Beginner, Intermediate, Hardcore, and Expert difficulty, cue-ball placement, spin, trajectory guidance, foul rules, shot replay, and match-result replay.",
      "Portfolio game"
    )
  ];

  for (const experience of profile.experience) {
    for (const role of experience.roles) {
      documents.push(makeDocument(
        `${role.title} at ${experience.company}`,
        `${role.title} at ${experience.company}. ${role.dates}; ${role.duration}; ${role.location}. ${role.description || ""} Skills: ${(role.skills || []).join(", ")}.`,
        "Portfolio profile"
      ));
    }
  }
  return documents;
}

function mapGitHubRepositories(repositories) {
  if (!Array.isArray(repositories)) throw new Error("GitHub returned an invalid repository list.");
  return repositories
    .filter((repository) => repository && !repository.fork && typeof repository.name === "string")
    .map((repository) => {
      const topics = Array.isArray(repository.topics) ? repository.topics.join(", ") : "";
      const summary = [
        repository.description || `Public project named ${repository.name}.`,
        repository.language ? `Primary language: ${repository.language}.` : "",
        topics ? `Topics: ${topics}.` : ""
      ].filter(Boolean).join(" ");
      return makeDocument(
        `GitHub repository: ${repository.name}`,
        `${repository.full_name || `Alokesh07/${repository.name}`}. ${summary} Stars: ${Number(repository.stargazers_count) || 0}.`,
        "GitHub",
        repository.html_url || `https://github.com/Alokesh07/${repository.name}`
      );
    });
}

async function fetchGitHubDocuments() {
  if (githubCache.documents.length && Date.now() - githubCache.fetchedAt < githubCacheDurationMs) {
    return { documents: githubCache.documents, warning: "" };
  }
  if (githubRequest) return githubRequest;

  githubRequest = (async () => {
    try {
      const response = await fetch(githubApiUrl, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Alokesh-Portfolio-NOVA"
        },
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}.`);
      const documents = mapGitHubRepositories(await response.json());
      githubCache = { fetchedAt: Date.now(), documents };
      return { documents, warning: "" };
    } catch (error) {
      const warning = error instanceof Error ? error.message : "GitHub data could not be refreshed.";
      return {
        documents: githubCache.documents,
        warning: githubCache.documents.length
          ? `Using previously loaded GitHub data because refresh failed: ${warning}`
          : `GitHub data is temporarily unavailable: ${warning}`
      };
    } finally {
      githubRequest = null;
    }
  })();
  return githubRequest;
}

function rankDocuments(query, documents) {
  const queryTerms = expandQuery(query);
  if (!queryTerms.length || !documents.length) return [];

  const indexed = documents.map((document) => {
    const titleTokens = tokenize(document.title);
    const tokens = tokenize(`${document.title} ${document.content}`);
    const frequencies = new Map();
    for (const token of tokens) frequencies.set(token, (frequencies.get(token) || 0) + 1);
    return { document, titleTokens, frequencies, length: tokens.length };
  });
  const averageLength = indexed.reduce((total, item) => total + item.length, 0) / indexed.length || 1;

  return indexed.map((item) => {
    let score = 0;
    for (const term of queryTerms) {
      const frequency = item.frequencies.get(term) || 0;
      if (!frequency) continue;
      const documentFrequency = indexed.filter((entry) => entry.frequencies.has(term)).length;
      const inverseFrequency = Math.log(1 + (indexed.length - documentFrequency + 0.5) / (documentFrequency + 0.5));
      const lengthNormalization = 1.2 * (1 - 0.75 + 0.75 * item.length / averageLength);
      score += inverseFrequency * (frequency * 2.2) / (frequency + lengthNormalization);
      if (item.titleTokens.includes(term)) score += inverseFrequency * 0.8;
    }
    return { document: item.document, score };
  }).filter((item) => item.score > 0.35)
    .sort((first, second) => second.score - first.score)
    .slice(0, 3);
}

export async function answerFromPortfolioKnowledge(query) {
  const github = await fetchGitHubDocuments();
  const documents = [...makeProfileDocuments(), ...github.documents];
  const matches = rankDocuments(query, documents);
  const sources = [...new Map(matches.map(({ document }) => [
    `${document.source}:${document.url || document.title}`,
    { label: document.title, source: document.source, url: document.url }
  ])).values()];
  if (!matches.length) {
    return {
      reply: "I couldn't find a reliable answer in the portfolio profile or public GitHub repository data. Try asking about skills, experience, projects, education, contact details, GitHub repositories, or the pool game.",
      sources: [],
      warning: github.warning
    };
  }

  const reply = matches.map(({ document }) => `${document.title}: ${document.content}`).join("\n\n");
  return {
    reply,
    sources,
    warning: github.warning
  };
}

export function resetGitHubKnowledgeCache() {
  githubCache = { fetchedAt: 0, documents: [] };
  githubRequest = null;
}

export { mapGitHubRepositories, rankDocuments };
