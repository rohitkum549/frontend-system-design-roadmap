import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

const ROOT_DIR = path.resolve(__dirname, "..");

const SECTION_LABELS: Record<string, string> = {
  "01-rendering": "1. Rendering",
  "02-performance": "2. Performance",
  "03-state-management": "3. State Management",
  "04-networking": "4. Networking",
  "05-architecture": "5. Architecture",
  "06-caching": "6. Caching",
  "07-security": "7. Security",
  "08-accessibility": "8. Accessibility",
  "09-observability": "9. Observability",
};

function formatTitleFromFile(filename: string): string {
  const base = filename.replace(/\.md$/i, "");
  return base
    .replace(/^(\d+)-/, "$1. ")
    .split("-")
    .map((part) => {
      if (/^(csr|ssr|ssg|isr|rsc|seo|lcp|inp|cls|ttfb|api|bff|cors|http|pwa|cdn|xss|csrf|csp|jwt|pkce|aria|wcag|rtl|rum|e2e|ci)$/i.test(part)) {
        return part.toUpperCase();
      }
      if (/^(vs|and|of|to|in|as|for)$/i.test(part)) {
        return part.toLowerCase();
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function getNotesSidebarGroups() {
  const notesDir = path.join(ROOT_DIR, "notes");
  if (!fs.existsSync(notesDir)) return [];

  const sections = fs
    .readdirSync(notesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  return sections.map((section) => {
    const sectionDir = path.join(notesDir, section);
    const items = fs
      .readdirSync(sectionDir)
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => ({
        text: formatTitleFromFile(file),
        link: `/notes/${section}/${file.replace(/\.md$/, "")}`,
      }));

    return {
      text: SECTION_LABELS[section] ?? section,
      collapsed: false,
      items,
    };
  });
}

function getLabsSidebarItems() {
  const labsDir = path.join(ROOT_DIR, "labs");
  if (!fs.existsSync(labsDir)) return [];

  const items: Array<{ text: string; link: string }> = [];
  const sections = fs
    .readdirSync(labsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const section of sections) {
    const sectionDir = path.join(labsDir, section);
    const labs = fs
      .readdirSync(sectionDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const lab of labs) {
      if (fs.existsSync(path.join(sectionDir, lab, "README.md"))) {
        items.push({
          text: `Lab: ${formatTitleFromFile(lab)}`,
          link: `/labs/${section}/${lab}/README`,
        });
      }
    }
  }
  return items;
}

export default withMermaid(
  defineConfig({
    title: "Frontend System Design",
    description:
      "180-concept Frontend System Design Roadmap with 10-point Senior SWE notes, Mermaid diagrams, and runnable labs.",
    base: "/frontend-system-design-roadmap/",
    cleanUrls: true,
    lastUpdated: true,
    ignoreDeadLinks: "localhostLinks",
    srcExclude: ["**/node_modules/**", "**/labs/**/node_modules/**"],

    themeConfig: {
      nav: [
        { text: "Home", link: "/" },
        { text: "Tracker (0/180)", link: "/PROGRESS" },
        { text: "Start Reading", link: "/notes/01-rendering/01-csr-vs-ssr" },
        { text: "Mock Interviews", link: "/mock-interviews/README" },
      ],
      sidebar: [
        {
          text: "Overview",
          items: [
            { text: "Guide & Setup", link: "/README" },
            { text: "Progress Tracker (180)", link: "/PROGRESS" },
            { text: "Mock Interviews", link: "/mock-interviews/README" },
          ],
        },
        ...getNotesSidebarGroups(),
        {
          text: "Hands-on Labs",
          collapsed: false,
          items: getLabsSidebarItems(),
        },
      ],
      socialLinks: [
        {
          icon: "github",
          link: "https://github.com/rohitkum549/frontend-system-design-roadmap",
        },
      ],
      search: {
        provider: "local",
      },
      outline: {
        level: [2, 3],
      },
      editLink: {
        pattern:
          "https://github.com/rohitkum549/frontend-system-design-roadmap/edit/main/:path",
        text: "Edit this page on GitHub",
      },
      footer: {
        message: "Built for Senior Frontend Engineering Interview Prep",
      },
    },
    mermaid: {
      theme: "default",
    },
  })
);
