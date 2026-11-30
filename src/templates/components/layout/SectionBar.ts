export const sectionBarTemplate = `"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useVariant } from "@/components/useVariant";
import { joinVariantSlug } from "@/utils/variants";
import { useStrings } from "@/components/useStrings";

interface SectionConfig {
  label: string;
  slug: string;
  directory?: string;
}

/** A tab that leaves the site (a sections.json entry with a \`url\`). It
 *  follows the section whose slug is \`after\`, or leads when that is null. */
interface SectionLink {
  label: string;
  url: string;
  after: string | null;
}

interface SectionBarProps {
  sections: SectionConfig[];
  links?: SectionLink[];
  /** Section slugs that have pages in each language/version prefix; a
   *  section absent from the current prefix is not shown there. */
  variantSections?: Record<string, string[]>;
}

// The section tabs inside the header. Styles: app/styles (.dcp-section-bar).
function SectionBar({
  sections,
  links = [],
  variantSections,
}: SectionBarProps) {
  const { prefix, rest } = useVariant();
  const t = useStrings();
  const visibleSections = variantSections
    ? sections.filter((section) =>
        (variantSections[prefix] ?? []).includes(section.slug),
      )
    : sections;

  const activeSection = visibleSections.find((section) => {
    if (section.slug === "") return false;
    return rest === section.slug || rest.startsWith(section.slug + "/");
  });

  const activeSectionSlug = activeSection ? activeSection.slug : "";

  // External tabs keep their sections.json place, next to the section they
  // follow, and show in every language and version.
  const linksAfter = (slug: string | null) =>
    links
      .filter((link) => link.after === slug)
      .map((link) => (
        <a
          key={"link:" + link.url}
          className="dcp-section-bar__link"
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          data-external=""
        >
          {link.label}
          <ArrowUpRight size={14} aria-hidden="true" />
          <span className="dcp-visually-hidden"> {t.opensInNewTab}</span>
        </a>
      ));

  return (
    <nav className="dcp-section-bar" aria-label={t.sections}>
      {linksAfter(null)}
      {sections.flatMap((section) => [
        ...(visibleSections.includes(section)
          ? [
              <Link
                key={section.slug}
                className="dcp-section-bar__link"
                href={"/" + joinVariantSlug(prefix, section.slug)}
                data-active={activeSectionSlug === section.slug || undefined}
              >
                {section.label}
              </Link>,
            ]
          : []),
        ...linksAfter(section.slug),
      ])}
    </nav>
  );
}

export { SectionBar };
`;
