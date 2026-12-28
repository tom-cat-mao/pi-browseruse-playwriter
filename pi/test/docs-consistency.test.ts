import fs from "node:fs";
import { describe, expect, it } from "vitest";

function githubSlug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9 _-]/g, "")
    .replace(/ /g, "-");
}

function headingSlugs(markdown: string): Set<string> {
  const slugs = new Set<string>();
  for (const line of markdown.split("\n")) {
    const match = /^#{1,6}\s+(.+?)\s*$/.exec(line);
    if (match) slugs.add(githubSlug(match[1]));
  }
  return slugs;
}

function h2Count(markdown: string): number {
  return markdown.split("\n").filter((line) => {
    return line.startsWith("## ");
  }).length;
}

function subSectionBody(markdown: string, title: string): string {
  const lines = markdown.split("\n");
  const start = lines.indexOf(`### ${title}`);
  if (start < 0) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => {
    return /^#{1,6}\s/.test(line);
  });
  return (end < 0 ? rest : rest.slice(0, end)).join("\n");
}

const rootEn = fs.readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const rootZh = fs.readFileSync(new URL("../../README.zh-CN.md", import.meta.url), "utf8");
const piReadme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");

describe("documentation consistency", () => {
  it("resolves every pi/README.md anchor link against root README headings", () => {
    const slugs = headingSlugs(rootEn);
    const anchors = [...piReadme.matchAll(/\]\(\.\.\/README\.md#([^)]+)\)/g)].map((match) => {
      return match[1];
    });
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      expect(slugs.has(anchor), anchor).toBe(true);
    }
  });

  it("keeps the custom runtime endpoint section in sync across both root READMEs", () => {
    expect(h2Count(rootZh)).toBe(h2Count(rootEn));
    expect(rootEn).toContain("### Custom local runtime endpoint");
    expect(rootZh).toContain("### 自定义本地 runtime 端点");

    const bodies = [
      subSectionBody(rootEn, "Custom local runtime endpoint"),
      subSectionBody(rootZh, "自定义本地 runtime 端点"),
    ];
    for (const body of bodies) {
      expect(body.length).toBeGreaterThan(0);
      for (const token of [
        "19989",
        "PI_BROWSER_HOST",
        "PI_BROWSER_PORT",
        "PLAYWRITER_PORT",
        "piBrowserToken",
        "mcp-extension build",
        "build:firefox",
      ]) {
        expect(body, token).toContain(token);
      }
    }
  });
});
