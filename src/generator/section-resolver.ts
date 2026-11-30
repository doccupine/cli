import { generateSlug } from "../lib/utils.js";
import { slugifySegment } from "../lib/openapi.js";
import type { SectionConfig, SectionLink } from "../lib/types.js";

export interface SectionDocument {
  filePath: string;
  frontmatter: Record<string, any>;
}

export interface SectionRoute {
  sectionSlug: string;
  pageSlug: string;
}

/** A section route plus the variant (language/version) folder it was
 *  resolved under. `prefix` is the URL prefix of that variant ("" at the
 *  docs root); `locale`/`version` are present only when configured. */
export interface ResolvedPageRoute extends SectionRoute {
  prefix?: string;
  locale?: string;
  version?: string;
}

/** The tabs `sections.json` declares: `sections` are the doc sections
 *  (`null` when it declares none, so frontmatter discovery still applies),
 *  `links` the external tabs, entries with a `url` instead of a `slug`. */
export interface ParsedSectionsFile {
  sections: SectionConfig[] | null;
  links: SectionLink[];
}

/** An external tab's address: an absolute http(s) URL, so a `javascript:` or
 *  `data:` link cannot reach the header through configuration. */
function validateSectionLinkUrl(value: unknown, index: number): string {
  const raw = typeof value === "string" ? value.trim() : "";
  let parsed: URL | null = null;
  try {
    parsed = new URL(raw);
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    (parsed.protocol !== "https:" && parsed.protocol !== "http:")
  ) {
    throw new Error(
      `sections.json entry ${index + 1} needs an absolute http(s) url, such as "https://example.com"`,
    );
  }
  return parsed.href;
}

export function parseSectionsFile(parsed: unknown): ParsedSectionsFile {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { sections: null, links: [] };
  }

  const seenLabels = new Set<string>();
  const seenSlugs = new Set<string>();
  const sections: SectionConfig[] = [];
  const links: SectionLink[] = [];
  parsed.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`sections.json entry ${index + 1} must be an object`);
    }
    const candidate = entry as Record<string, unknown>;
    const label =
      typeof candidate.label === "string" ? candidate.label.trim() : "";
    if (!label) {
      throw new Error(
        `sections.json entry ${index + 1} needs a non-empty label`,
      );
    }
    if (seenLabels.has(label)) {
      throw new Error(`Duplicate section label or slug at entry ${index + 1}`);
    }
    seenLabels.add(label);

    if (candidate.url !== undefined) {
      if (candidate.slug !== undefined || candidate.directory !== undefined) {
        throw new Error(
          `sections.json entry ${index + 1} has a url, so it cannot also have a slug or directory`,
        );
      }
      const url = validateSectionLinkUrl(candidate.url, index);
      const previous = sections[sections.length - 1];
      links.push({ label, url, after: previous ? previous.slug : null });
      return;
    }

    const slug =
      typeof candidate.slug === "string" ? candidate.slug.trim() : "";
    if (
      slug !== "" &&
      (slug !== slugifySegment(slug) ||
        slug.includes("/") ||
        slug === "." ||
        slug === "..")
    ) {
      throw new Error(
        `Unsafe section slug "${slug}"; use a lowercase URL segment such as "${slugifySegment(slug)}"`,
      );
    }
    if (seenSlugs.has(slug)) {
      throw new Error(`Duplicate section label or slug at entry ${index + 1}`);
    }
    seenSlugs.add(slug);

    let directory: string | undefined;
    if (candidate.directory !== undefined) {
      if (typeof candidate.directory !== "string") {
        throw new Error(
          `sections.json directory at entry ${index + 1} must be a string`,
        );
      }
      directory = candidate.directory
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "");
      const parts = directory.split("/");
      if (
        !directory ||
        parts.some(
          (part) =>
            part === "." || part === ".." || part !== slugifySegment(part),
        )
      ) {
        throw new Error(`Unsafe section directory "${candidate.directory}"`);
      }
    }

    sections.push({ label, slug, ...(directory ? { directory } : {}) });
  });

  return { sections: sections.length > 0 ? sections : null, links };
}

/** Places links from a `sections.json` that declares no sections of its own
 *  (the sections come from frontmatter): they follow the last section, since
 *  the file gives them nothing else to follow. */
export function anchorSectionLinks(
  links: SectionLink[],
  fileHasSections: boolean,
  sections: SectionConfig[] | null,
): SectionLink[] {
  const last = sections?.[sections.length - 1];
  if (fileHasSections || !last) return links;
  return links.map((link) => ({ ...link, after: last.slug }));
}

export function validateSectionsConfig(
  parsed: unknown,
): SectionConfig[] | null {
  return parseSectionsFile(parsed).sections;
}

export function discoverSections(
  documents: SectionDocument[],
): SectionConfig[] | null {
  const sectionMap = new Map<string, { label: string; order: number }>();
  let hasUnsectionedPages = false;
  let defaultSectionLabel = "Docs";

  for (const { filePath, frontmatter } of documents) {
    if (typeof frontmatter.section === "string" && frontmatter.section.trim()) {
      const label = frontmatter.section.trim();
      const order =
        typeof frontmatter.sectionOrder === "number"
          ? frontmatter.sectionOrder
          : 0;
      const existing = sectionMap.get(label);
      if (!existing || order < existing.order) {
        sectionMap.set(label, { label, order });
      }
    } else {
      hasUnsectionedPages = true;
    }

    if (
      (filePath === "index.mdx" || filePath === "./index.mdx") &&
      typeof frontmatter.sectionLabel === "string" &&
      frontmatter.sectionLabel.trim()
    ) {
      defaultSectionLabel = frontmatter.sectionLabel.trim();
    }
  }

  if (sectionMap.size === 0) return null;

  const sorted = [...sectionMap.values()].sort((a, b) => a.order - b.order);
  const sections: SectionConfig[] = [];

  if (hasUnsectionedPages) {
    sections.push({ label: defaultSectionLabel, slug: "" });
  }

  const usedSlugs = new Set<string>(sections.map((section) => section.slug));
  for (const section of sorted) {
    const slug = slugifySegment(section.label);
    if (usedSlugs.has(slug)) {
      throw new Error(
        `Section labels resolve to the same slug "${slug}". Rename one section or define sections.json explicitly.`,
      );
    }
    usedSlugs.add(slug);
    sections.push({ label: section.label, slug });
  }

  return sections;
}

export function addApiReferenceSection(
  sections: SectionConfig[] | null,
  hasApiReference: boolean,
  apiBaseSlug: string,
): SectionConfig[] | null {
  if (!hasApiReference) return sections;
  const apiSection: SectionConfig = {
    label: "API Reference",
    slug: apiBaseSlug,
  };
  if (!sections || sections.length === 0) {
    return [{ label: "Documentation", slug: "" }, apiSection];
  }
  if (sections.some((section) => section.slug === apiBaseSlug)) return sections;
  return [...sections, apiSection];
}

export function determineSectionRoute(
  filePath: string,
  frontmatter: Record<string, any>,
  sections: SectionConfig[] | null,
): SectionRoute {
  if (!sections || sections.length === 0) {
    return { sectionSlug: "", pageSlug: generateSlug(filePath) };
  }

  const normalizedPath = filePath.replace(/\\/g, "/");
  const firstDir = normalizedPath.includes("/")
    ? normalizedPath.split("/")[0]
    : "";

  for (const section of sections) {
    if (!section.directory) continue;
    const dirPrefix = section.directory + "/";
    if (normalizedPath.startsWith(dirPrefix)) {
      return {
        sectionSlug: section.slug,
        pageSlug: generateSlug(normalizedPath.slice(dirPrefix.length)),
      };
    }
  }

  if (firstDir) {
    const match = sections.find((section) => section.slug === firstDir);
    if (match) {
      const pathForSlug = normalizedPath.slice(firstDir.length + 1);
      return {
        sectionSlug: match.slug,
        pageSlug: generateSlug(pathForSlug),
      };
    }
  }

  if (frontmatter.section) {
    const label = frontmatter.section as string;
    const match = sections.find((section) => section.label === label);
    if (match) {
      let pathForSlug = filePath;
      if (firstDir && firstDir === match.slug) {
        pathForSlug = normalizedPath.slice(firstDir.length + 1);
      }

      return {
        sectionSlug: match.slug,
        pageSlug: generateSlug(pathForSlug),
      };
    }
  }

  return {
    sectionSlug: "",
    pageSlug: generateSlug(filePath),
  };
}
