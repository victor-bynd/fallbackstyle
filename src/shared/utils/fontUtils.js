
/**
 * Calculates the numeric line height for a given font and line height setting.
 * Handles 'normal' and unitless line heights by using font metrics if available.
 * 
 * @param {string|number} lineHeight - The line height setting (e.g. 1.2, 'normal', '1.5')
 * @param {Object} fontObject - The parsed opentype.js font object
 * @returns {number|string} The calculated numeric line height (or 'normal')
 */
export const calculateNumericLineHeight = (lineHeight, fontObject, overrides = {}) => {
    let numLineHeight = parseFloat(lineHeight);

    const sizeAdjust = Number(overrides?.sizeAdjust) || 1;

    // Check if any vertical metric overrides are active
    const hasActiveOverrides = overrides && (
        (overrides.ascentOverride !== undefined && overrides.ascentOverride !== '') ||
        (overrides.descentOverride !== undefined && overrides.descentOverride !== '') ||
        (overrides.lineGapOverride !== undefined && overrides.lineGapOverride !== '')
    );

    if (lineHeight === 'normal' || (typeof lineHeight === 'number' && isNaN(lineHeight)) || hasActiveOverrides) {
        if (fontObject) {
            // MATCH LOGIC WITH MetricGuidesOverlay: Prioritize hhea
            const hhea = fontObject.tables?.hhea;
            const os2 = fontObject.tables?.os2;
            const upem = fontObject.unitsPerEm || 1000;

            let ascender = fontObject.ascender;
            let descender = fontObject.descender;
            let lineGap = 0;

            // 1. Get Base Metrics
            const isValid = (n) => n !== undefined && n !== null && n !== '';

            if (isValid(hhea?.ascender)) {
                ascender = hhea.ascender;
                descender = hhea.descender;
                lineGap = hhea.lineGap || 0;
            } else if (isValid(os2?.sTypoAscender)) {
                ascender = os2.sTypoAscender;
                descender = os2.sTypoDescender;
                lineGap = os2.sTypoLineGap || 0;
            }

            // 2. Apply Overrides (if 'normal' behavior is affected)
            // CSS overrides define these relative to the Em Box (unitsPerEm)
            if (isValid(overrides.ascentOverride)) {
                ascender = overrides.ascentOverride * upem;
            }
            if (isValid(overrides.descentOverride)) {
                descender = -1 * Math.abs(overrides.descentOverride * upem);
            }
            if (isValid(overrides.lineGapOverride)) {
                lineGap = overrides.lineGapOverride * upem;
            }

            // 3. Calculate New Metrics (With Overrides)
            // sizeAdjust scales the glyphs and metrics associated with the font
            const newMetricHeight = ((Math.abs(ascender) + Math.abs(descender) + lineGap) / upem) * sizeAdjust;

            if (typeof lineHeight === 'number' && !isNaN(lineHeight)) {
                // If user provided a specific line height (e.g. 1.2), we ensure the override
                // is sufficient. If the override results in TALLER line height, we use it.
                numLineHeight = Math.max(lineHeight, newMetricHeight);
            } else {
                // If 'normal' or 'auto', use the full metric height
                numLineHeight = newMetricHeight;
            }
        } else {
            if (typeof lineHeight === 'number' && !isNaN(lineHeight)) {
                numLineHeight = lineHeight;
            } else {
                numLineHeight = 'normal';
            }
        }
    }

    return numLineHeight;
};

/**
 * Checks whether an opentype.js fontObject can render a character, either via a direct
 * cmap lookup or via Unicode canonical decomposition (matching browser text shaping).
 *
 * @param {Object|null|undefined} fontObject - Parsed opentype.js font object
 * @param {string} char - Single character to check
 * @returns {boolean}
 */
export const hasGlyphForChar = (fontObject, char) => {
    if (!fontObject || !char) return false;

    const hasDirectGlyph = (c) => {
        try {
            return fontObject.charToGlyphIndex(c) !== 0;
        } catch {
            return false;
        }
    };

    if (hasDirectGlyph(char)) return true;

    const nfd = char.normalize('NFD');
    if (nfd === char) return false;

    const parts = [...nfd];
    if (parts.every(hasDirectGlyph)) return true;

    // Also check partial canonical composition prefixes (e.g., 'ế' -> 'ê' + '\u0301')
    for (let i = parts.length - 1; i >= 2; i--) {
        const prefix = parts.slice(0, i).join('');
        const composedPrefix = prefix.normalize('NFC');
        if (
            composedPrefix !== prefix &&
            hasDirectGlyph(composedPrefix) &&
            parts.slice(i).every(hasDirectGlyph)
        ) {
            return true;
        }
    }

    return false;
};
