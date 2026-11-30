import { describe, expect, it } from "vitest";

import { siteLayoutTemplate } from "../lib/layout.js";
import {
  anchorSectionLinks,
  parseSectionsFile,
  validateSectionsConfig,
} from "./section-resolver.js";

describe("parseSectionsFile external links", () => {
  it("splits url entries from sections and records which section they follow", () => {
    const parsed = parseSectionsFile([
      { label: "Blog", url: "https://example.com/blog" },
      { label: "Docs", slug: "" },
      { label: "Platform", slug: "platform" },
      { label: "Changelog", url: "https://example.com/changelog" },
    ]);
    expect(parsed.sections).toEqual([
      { label: "Docs", slug: "" },
      { label: "Platform", slug: "platform" },
    ]);
    expect(parsed.links).toEqual([
      { label: "Blog", url: "https://example.com/blog", after: null },
      {
        label: "Changelog",
        url: "https://example.com/changelog",
        after: "platform",
      },
    ]);
  });

  it("keeps validateSectionsConfig to the doc sections", () => {
    expect(
      validateSectionsConfig([
        { label: "Docs", slug: "" },
        { label: "Status", url: "https://status.example.com" },
      ]),
    ).toEqual([{ label: "Docs", slug: "" }]);
  });

  it("returns no sections when the file only has links", () => {
    expect(
      parseSectionsFile([
        { label: "Status", url: "https://status.example.com" },
      ]).sections,
    ).toBeNull();
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,hi",
    "/relative/path",
    "example.com",
    "",
    42,
  ])("rejects the url %j", (url) => {
    expect(() =>
      parseSectionsFile([
        { label: "Docs", slug: "" },
        { label: "Bad", url },
      ]),
    ).toThrow(/absolute http\(s\) url/);
  });

  it("rejects a url entry that also has a slug or directory", () => {
    expect(() =>
      parseSectionsFile([
        { label: "Blog", url: "https://example.com", slug: "blog" },
      ]),
    ).toThrow(/cannot also have a slug or directory/);
    expect(() =>
      parseSectionsFile([
        { label: "Blog", url: "https://example.com", directory: "blog" },
      ]),
    ).toThrow(/cannot also have a slug or directory/);
  });

  it("rejects a link label that repeats a section label", () => {
    expect(() =>
      parseSectionsFile([
        { label: "Docs", slug: "" },
        { label: "Docs", url: "https://example.com" },
      ]),
    ).toThrow(/Duplicate section label/);
  });
});

describe("siteLayoutTemplate external links", () => {
  const sections = [
    { label: "Docs", slug: "" },
    { label: "Platform", slug: "platform" },
  ];
  const links = [
    {
      label: "Changelog",
      url: "https://example.com/changelog",
      after: "platform",
    },
  ];

  it("hands the section bar the links", () => {
    const layout = siteLayoutTemplate([], sections, null, "modern", links);
    expect(layout).toContain("const doccupineSectionLinks = [");
    expect(layout).toContain('url: "https://example.com/changelog",');
    expect(layout).toContain("links={doccupineSectionLinks}");
  });

  it("leaves the layout unchanged without links", () => {
    expect(siteLayoutTemplate([], sections, null, "modern", [])).toBe(
      siteLayoutTemplate([], sections, null, "modern"),
    );
    expect(siteLayoutTemplate([], sections, null, "modern")).not.toContain(
      "doccupineSectionLinks",
    );
  });

  it("drops the links on a site without sections", () => {
    expect(siteLayoutTemplate([], null, null, "modern", links)).not.toContain(
      "doccupineSectionLinks",
    );
  });
});

describe("anchorSectionLinks", () => {
  const links = [
    { label: "Status", url: "https://status.example.com/", after: null },
  ];
  const sections = [
    { label: "Docs", slug: "" },
    { label: "Platform", slug: "platform" },
  ];

  it("puts links from a links-only file after the last section", () => {
    expect(anchorSectionLinks(links, false, sections)).toEqual([
      { ...links[0], after: "platform" },
    ]);
  });

  it("keeps the file's own placement when it declares sections", () => {
    expect(anchorSectionLinks(links, true, sections)).toBe(links);
  });
});
