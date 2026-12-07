import PptxGenJS from "pptxgenjs";
import { getContrastText, getReadableColor, toPptxColor } from "./slideColors";

function splitBulletItems(items, slideFormat) {
    const maxChars =
        slideFormat === "widescreen"
            ? 52
            : 42;

    const maxHeight =
        slideFormat === "widescreen"
            ? 5.0
            : 4.5;

    const slides = [];
    let current = [];
    let currentHeight = 0;
    let currentHideTitle = false;

    items.forEach((rawItem) => {

        if (rawItem?.pageBreak) {
            if (current.length) slides.push({ items: current, hideTitle: currentHideTitle });
            current = [];
            currentHeight = 0;
            currentHideTitle = Boolean(rawItem.hideTitle);
            return;
        }

        // Linea en blanco representada como null
        if (rawItem === null) {
            const blankH = 0.20;
            if (current.length && currentHeight + blankH > maxHeight) {
                slides.push({ items: current, hideTitle: currentHideTitle });
                current = [];
                currentHeight = 0;
            }
            current.push(null);
            currentHeight += blankH;
            return;
        }

        if (!rawItem) return;

        const item = typeof rawItem === "string" ? { text: rawItem } : rawItem;

        const text = item.text || "";
        if (!text) return;

        // Estimar líneas del texto principal
        const estimatedLines = text
            .split("\n")
            .reduce((total, line) => total + Math.max(1, Math.ceil(line.length / maxChars)), 0);

        let height = Math.max(0.55, estimatedLines * 0.33);

        // Añadir estimación para los sub-items si existen
        if (item.children && item.children.length) {
            const childCharsPerLine = Math.max(10, maxChars - 8);
            const childLines = item.children.reduce((t, c) => t + Math.max(1, Math.ceil((c.text || "").length / childCharsPerLine)), 0);
            const childHeight = Math.max(0.28, childLines * 0.28);
            height += childHeight;
        }

        // Si no cabe en la diapositiva actual, crear nueva
        if (current.length && currentHeight + height > maxHeight) {
            slides.push({ items: current, hideTitle: currentHideTitle });
            current = [];
            currentHeight = 0;
            currentHideTitle = false;
        }

        current.push({ ...item, height });
        currentHeight += height;
    });

    if (current.length) slides.push({ items: current, hideTitle: currentHideTitle });
    return slides;
}

export async function generatePPTX({
    sermon,
    fileName,
    footerMsg,
    includeIntro,
    includeConclusion,
    slideFormat,
    themeColor,
    slideDesign = "classic",
    slideBackground = "#FFFFFF",
    fontSettings = {},
    sectionPointLimit = 5,
    useBullets = false,
    startNumber = 1,
    headingColor = "#000000",
    titleColor = "#000000",
    romanColorMode = "theme",
    customRomanColor = "#000000",
    markerColorMode = "theme",
    customMarkerColor = "#000000",
}) {
    const pptx = new PptxGenJS();

    let SLIDE_W;
    let SLIDE_H;

    if (slideFormat === "standard") {
        // 4:3
        SLIDE_W = 10;
        SLIDE_H = 7.5;
    } else {
        // 16:9
        SLIDE_W = 13.333;
        SLIDE_H = 7.5;
    }

    pptx.defineLayout({
        name: "CUSTOM",
        width: SLIDE_W,
        height: SLIDE_H,
    });

    pptx.layout = "CUSTOM";

    pptx.author = "React Sermon App";
    pptx.subject = sermon.title;
    pptx.title = sermon.title;
    pptx.company = "ChatGPT";
    const THEMES = {
        wine: {
            dark: "7B1F1F",
            accent: "9B2C2C",
            redText: "8B1A1A",
        },

        blue: {
            dark: "1E3A8A",
            accent: "2563EB",
            redText: "1D4ED8",
        },

        green: {
            dark: "166534",
            accent: "22C55E",
            redText: "15803D",
        },

        purple: {
            dark: "6B21A8",
            accent: "9333EA",
            redText: "7E22CE",
        },

        gray: {
            dark: "6B7280",
            accent: "9CA3AF",
            redText: "4B5563",
        },

        black: {
            dark: "000000",
            accent: "333333",
            redText: "666666",
        },

        brown: {
            dark: "64483c",
            accent: "8B5E3C",
            redText: "7B4B3A",
        },
    };

    const selectedTheme = themeColor.startsWith("#")
        ? {
            dark: toPptxColor(themeColor),
            accent: toPptxColor(themeColor),
            redText: toPptxColor(themeColor),
        }
        : THEMES[themeColor] || THEMES.wine;

    const isModern = slideDesign === "modern";
    const isTemplate = slideDesign === "template";
    const textColor = toPptxColor(getContrastText(slideBackground));
    const templateHeaderTextColor = toPptxColor(getContrastText(`#${selectedTheme.dark}`));
    const titleHeadingColor = isTemplate
        ? templateHeaderTextColor
        : toPptxColor(headingColor);
    const coverTitleColor = isTemplate
        ? templateHeaderTextColor
        : toPptxColor(titleColor);
    const accentColor = toPptxColor(getReadableColor(slideBackground, `#${selectedTheme.redText}`));
    const romanMarkerColor = isTemplate
        ? templateHeaderTextColor
        : romanColorMode === "custom"
            ? toPptxColor(customRomanColor)
            : romanColorMode === "black"
                ? "000000"
                : accentColor;
    const listMarkerColor = markerColorMode === "custom"
        ? toPptxColor(customMarkerColor)
        : markerColorMode === "black"
            ? "000000"
            : accentColor;
    const mutedColor = toPptxColor(getReadableColor(slideBackground, textColor === "FFFFFF" ? "#E5E7EB" : "#666666"));

    const typography = {
        coverTitle: { fontFace: "Calibri", fontSize: 80 },
        reference: { fontFace: "Calibri", fontSize: 32 },
        heading: { fontFace: "Calibri", fontSize: 40 },
        content: { fontFace: "Calibri", fontSize: 32 },
        footer: { fontFace: "Calibri", fontSize: 14 },
        ...fontSettings,
    };

    const COLORS = {
        ...selectedTheme,
        white: "FFFFFF",
        text: textColor,
        gray: mutedColor,
        accent: accentColor,
        title: coverTitleColor,
        heading: titleHeadingColor,
        roman: romanMarkerColor,
        marker: listMarkerColor,
    };

    function addFooter(slide, text) {
        const normalizedText = text.replace(/\s*\n\s*/g, " ");
        if (isTemplate) {
            const templateText = normalizedText.replace(/^TEMA:/, "Tema:");
            slide.addShape("rect", {
                x: SLIDE_W * 0.056,
                y: SLIDE_H - 0.48,
                w: SLIDE_W * 0.888,
                h: 0.012,
                fill: { color: COLORS.dark },
                line: { color: COLORS.dark },
            });
            slide.addText(templateText, {
                x: SLIDE_W * 0.056,
                y: SLIDE_H - 0.42,
                w: SLIDE_W * 0.888,
                h: 0.32,
                align: "center",
                valign: "mid",
                fontFace: typography.footer.fontFace,
                fontSize: typography.footer.fontSize,
                color: COLORS.text,
                margin: 0,
            });
            return;
        }

        slide.addShape("rect", {
            x: 0,
            y: SLIDE_H - 0.55,
            w: SLIDE_W,
            h: 0.55,
            fill: {
                color: COLORS.dark,
            },
            line: {
                color: COLORS.dark,
            },
        });

        slide.addText(normalizedText.toUpperCase(), {
            x: 0,
            y: SLIDE_H - 0.55,
            w: SLIDE_W,
            h: 0.55,
            align: "center",
            valign: "mid",
            fontFace: typography.footer.fontFace,
            fontSize: typography.footer.fontSize,
            color: COLORS.white,
            bold: true,
            margin: 0,
            charSpacing: 2,
        });
    }

    function addTemplateHeader(slide, height = 1.22) {
        slide.addShape("rect", {
            x: 0,
            y: 0,
            w: SLIDE_W,
            h: height,
            fill: { color: COLORS.dark },
            line: { color: COLORS.dark },
        });
    }

    function addModernItemAccent(slide, x, y, height) {
        if (!isModern) return;

        slide.addShape("rect", {
            x,
            y,
            w: 0.04,
            h: Math.max(height, 0.32),
            fill: { color: COLORS.accent },
            line: { color: COLORS.accent },
        });
    }

    // ----------------------
    // PORTADA
    // ----------------------
    {
        const slide = pptx.addSlide();

        slide.background = {
            color: toPptxColor(slideBackground),
        };

        if (isTemplate) {
            slide.addShape("rect", {
                x: 0,
                y: 0,
                w: SLIDE_W,
                h: SLIDE_H * 0.647,
                fill: { color: COLORS.dark },
                line: { color: COLORS.dark },
            });
        } else if (isModern) {
            slide.addShape("rect", {
                x: (SLIDE_W - 0.8) / 2,
                y: 1.35,
                w: 0.8,
                h: 0.06,
                fill: { color: COLORS.accent },
                line: { color: COLORS.accent },
            });
        } else {
            // Barras laterales del diseño clásico.
            // slide.addShape("rect", {
            //     x: 0,
            //     y: 0,
            //     w: 0.18,
            //     h: SLIDE_H,
            //     fill: { color: COLORS.dark },
            //     line: { color: COLORS.dark },
            // });

            // slide.addShape("rect", {
            //     x: 0.22,
            //     y: 0,
            //     w: 0.08,
            //     h: SLIDE_H,
            //     fill: { color: COLORS.accent },
            //     line: { color: COLORS.accent },
            // });
        }

        // título
        const coverTitle = sermon.title || "TÍTULO";
        const coverTitleHeight = Math.max(1, coverTitle.split("\n").length * 1.15);
        slide.addText(
            coverTitle,
            {
                x: isTemplate ? 0.5 : isModern ? 1.1 : 1.2,
                y: isTemplate
                    ? 3.05 - (coverTitleHeight - 1) / 2
                    : (isModern ? 2.15 : 2.1) - (coverTitleHeight - 1) / 2,
                w: SLIDE_W - (isTemplate ? 1 : 2.2),
                h: coverTitleHeight,
                fontFace: typography.coverTitle.fontFace,
                fontSize: typography.coverTitle.fontSize,
                bold: !isTemplate,
                align: "center",
                color: COLORS.title,
                valign: "mid",
            }
        );

        // referencia
        slide.addText(
            sermon.reference || "",
            {
                x: isTemplate ? 0.8 : 2.0,
                y: isTemplate ? 5.1 : isModern ? 4.65 : 5.2,
                w: SLIDE_W - (isTemplate ? 1.6 : 4),
                h: 0.4,
                align: "center",
                fontFace: typography.reference.fontFace,
                fontSize: typography.reference.fontSize,
                color: isTemplate ? COLORS.text : COLORS.gray,
                charSpacing: 2,
            }
        );

        addFooter(slide, footerMsg);
    }

    // ----------------------
    // INTRODUCCIÓN
    // ----------------------

    if (includeIntro && sermon.intro.length > 0) {

        const introSlides = splitBulletItems(
            sermon.intro,
            slideFormat
        );

        introSlides.forEach(({ items: itemsChunk, hideTitle }, index) => {

            const slide = pptx.addSlide();

            slide.background = {
                color: toPptxColor(slideBackground),
            };

            if (!hideTitle) {
                if (isTemplate) addTemplateHeader(slide);
                slide.addText(
                    "INTRODUCCIÓN",
                    {
                        x: isTemplate ? 0.78 : isModern ? 0.7 : 0.5,
                        y: isTemplate ? 0.22 : isModern ? 0.42 : 0.3,
                        w: SLIDE_W - (isTemplate ? 1.56 : isModern ? 1.4 : 1),
                        h: isTemplate ? 0.75 : 0.4,
                        fontFace: typography.heading.fontFace,
                        fontSize: typography.heading.fontSize,
                        bold: !isTemplate,
                        color: COLORS.heading,
                        align: isTemplate ? "left" : isModern ? "center" : "left",
                    }
                );

                if (!isTemplate) slide.addShape("rect", {
                    x: isModern ? (SLIDE_W - 0.8) / 2 : 0.5,
                    y: isModern ? 1.02 : 0.9,
                    w: isModern ? 0.8 : SLIDE_W - 1,
                    h: isModern ? 0.05 : 0.03,
                    fill: { color: isModern ? COLORS.accent : COLORS.dark },
                    line: { color: isModern ? COLORS.accent : COLORS.dark },
                });
            }

            let y = hideTitle ? 0.35 : isTemplate ? 1.8 : isModern ? 1.3 : 1.15;

            itemsChunk.forEach(item => {

                // Espacio en blanco
                if (item === null) {
                    y += 0.20;
                    return;
                }

                const contentText = [
                    item.text,
                    ...(item.children || []).map(
                        (child) => `${child.letter}) ${child.text}`
                    ),
                ].join("\n");

                const marker = item.bullet
                    ? {
                        text: "• ",
                        options: {
                            bold: true,
                            color: COLORS.marker,
                        },
                    }
                    : typeof item.number === "number"
                        ? {
                            text: `${item.number}. `,
                            options: {
                                bold: true,
                                color: COLORS.marker,
                            },
                        }
                        : null;

                addModernItemAccent(slide, 0.78, y, item.height);
                slide.addText(
                    marker
                        ? [marker, { text: contentText, options: { color: COLORS.text } }]
                        : [{ text: contentText, options: { color: COLORS.text } }],
                    {
                        x: isTemplate ? 0.78 : isModern ? 1.0 : 0.8,
                        y,
                        w: SLIDE_W - (isTemplate ? 1.56 : isModern ? 2 : 1.4),
                        h: item.height,
                        fontFace: typography.content.fontFace,
                        fontSize: typography.content.fontSize,
                        breakLine: true,
                        margin: 0,
                    }
                );

                y += item.height + 0.24;

            });

            addFooter(
                slide,
                `TEMA: ${sermon.title}`
            );

        });
    }

    // ----------------------
    // SECCIONES
    // ----------------------

    sermon.sections.forEach((section) => {

        let currentSlide;
        let y;
        let topY;
        let bottomLimit;

        let itemNumber = 1;

        function createSectionSlide(isContinuation = false, hideTitle = false) {

            currentSlide = pptx.addSlide();

            currentSlide.background = {
                color: toPptxColor(slideBackground),
            };

            let dividerY = isTemplate ? 1.22 : 0.2;
            let templateHeaderHeight = 1.22;

            if (!hideTitle) {
                const sectionTitle =
                    (section.num ? `${section.num}. ` : "") +
                    `${section.title}` +
                    (section.ref ? ` (${section.ref})` : "");

                const titleCharsPerLine =
                    slideFormat === "widescreen"
                        ? 38
                        : 30;

                const estimatedTitleLines = Math.max(
                    1,
                    sectionTitle.split("\n").reduce(
                        (total, line) => total + Math.max(1, Math.ceil(line.length / titleCharsPerLine)),
                        0,
                    ),
                );

                const templateBaseFontSize = Math.min(
                    typography.heading.fontSize,
                    estimatedTitleLines > 1 ? 32 : 40,
                );
                const templateHeadingFontSize = Math.max(
                    Math.min(templateBaseFontSize, 18),
                    Math.min(
                        templateBaseFontSize,
                        (1.08 * 72) / (estimatedTitleLines * 1.3),
                    ),
                );
                templateHeaderHeight = Math.max(
                    1.22,
                    (estimatedTitleLines * templateHeadingFontSize * 1.3) / 72 + 0.14,
                );
                const titleHeight = isTemplate
                    ? templateHeaderHeight - 0.14
                    : Math.max(0.55, estimatedTitleLines * 0.38);

                if (isTemplate) addTemplateHeader(currentSlide, templateHeaderHeight);

                dividerY = isTemplate
                    ? 1.22
                    : (isModern ? 0.42 : 0.35) + titleHeight + 0.08;

                const sectionTitleParts = section.num
                    ? [
                        {
                            text: `${section.num}. `,
                            options: {
                                bold: !isTemplate,
                                color: COLORS.roman,
                            },
                        },
                        {
                            text: section.title + (section.ref ? ` (${section.ref})` : ""),
                            options: {
                                color: COLORS.heading,
                            },
                        },
                    ]
                    : [
                        {
                            text: section.title + (section.ref ? ` (${section.ref})` : ""),
                            options: {
                                color: COLORS.heading,
                                bold: !isTemplate,
                            },
                        },
                    ];

                currentSlide.addText(
                    sectionTitleParts,
                    {
                        x: isTemplate ? 0.78 : 0.7,
                        y: isTemplate ? 0.07 : isModern ? 0.42 : 0.35,
                        w: SLIDE_W - (isTemplate ? 1.56 : isModern ? 1.4 : 1),
                        h: titleHeight,
                        fontFace: typography.heading.fontFace,
                        fontSize: isTemplate
                            ? templateHeadingFontSize
                            : estimatedTitleLines > 1
                                ? Math.min(typography.heading.fontSize, 32)
                                : typography.heading.fontSize,
                        bold: !isTemplate,
                        breakLine: true,
                        margin: 0,
                        ...(isTemplate ? { valign: "mid" } : {}),
                        align: isTemplate ? "left" : isModern ? "center" : "left",
                    }
                );

                if (!isTemplate) currentSlide.addShape(
                    "rect",
                    {
                        x: isModern ? (SLIDE_W - 0.8) / 2 : 0.5,
                        y: dividerY,
                        w: isModern ? 0.8 : SLIDE_W - 1,
                        h: isModern ? 0.05 : 0.03,
                        fill: {
                            color: isModern ? COLORS.accent : COLORS.dark,
                        },
                        line: {
                            color: isModern ? COLORS.accent : COLORS.dark,
                        },
                    }
                );
            }

            addFooter(
                currentSlide,
                `TEMA: ${sermon.title}`
            );

            topY = hideTitle
                ? 0.35
                : isTemplate
                    ? templateHeaderHeight + 0.58
                    : dividerY + (isModern ? 0.35 : 0.28);

            bottomLimit =
                SLIDE_H - 0.9;

            y = topY;
        }

        createSectionSlide(false);

        let hasContentOnSlide = false;
        let pointsOnSlide = 0;

        for (let i = 0; i < section.items.length; i++) {
            const item = section.items[i];

            if (item === null) {
                const blankHeight = 0.2;
                if (hasContentOnSlide && y + blankHeight > bottomLimit) {
                    createSectionSlide(true);
                    hasContentOnSlide = false;
                    pointsOnSlide = 0;
                }
                y += blankHeight;
                continue;
            }

            if (item?.pageBreak) {
                const nextRealItem = section.items.slice(i + 1).find((next) => next && !next.pageBreak);
                if (nextRealItem && hasContentOnSlide) {
                    createSectionSlide(true, Boolean(item.hideTitle));
                    hasContentOnSlide = false;
                    pointsOnSlide = 0;
                }
                continue;
            }

            // -------- texto completo --------

            const text = typeof item === "string" ? item : (item && item.text) || "";
            if (!text) continue;

            // -------- cálculo de líneas --------

            const charsPerLine =
                slideFormat === "widescreen"
                    ? 52
                    : 42;

            const estimatedLines =
                text
                    .split("\n")
                    .reduce(
                        (total, line) =>
                            total +
                            Math.ceil(
                                line.length /
                                charsPerLine
                            ),
                        0
                    );

            const textHeight =
                Math.max(
                    0.55,
                    estimatedLines * 0.33
                );

            // Estimar altura de sub-items si existen
            let childrenHeight = 0;
            if (item.children && item.children.length) {
                const childChars = Math.max(10, charsPerLine - 8);
                const childLines = item.children.reduce((t, c) => t + Math.max(1, Math.ceil((c.text || "").length / childChars)), 0);
                childrenHeight = Math.max(0.28, childLines * 0.28);
            }

            const totalHeight = textHeight + childrenHeight;

            // -------- nueva diapositiva --------

            if (
                hasContentOnSlide &&
                (
                    pointsOnSlide >= sectionPointLimit ||
                    y + totalHeight > bottomLimit
                )
            ) {
                createSectionSlide(true);
                hasContentOnSlide = false;
                pointsOnSlide = 0;
            }

            // -------- número --------
            const isBullet = item.bullet === true;
            const isNumbered = typeof item.number === "number";
            const itemNumberToShow =
                isNumbered
                    ? item.number
                    : itemNumber;

            addModernItemAccent(currentSlide, 0.62, y, totalHeight);

            if (isBullet || isNumbered) {
                currentSlide.addText(
                    isBullet ? "\u2022" : `${itemNumberToShow}.`,
                    {
                        x: isModern ? 0.8 : 0.9,
                        y,
                        w: 0.35,
                        h: textHeight,

                        fontFace: typography.content.fontFace,

                        fontSize: typography.content.fontSize,

                        bold: true,

                            color: COLORS.marker,

                        margin: 0,
                    }
                );
            }

            // -------- texto principal --------

            currentSlide.addText(
                item.text,
                {
                    x: isBullet || isNumbered
                        ? (isModern ? 1.25 : 1.35)
                        : (isModern ? 0.8 : 0.9),
                    y,
                    w: isBullet || isNumbered
                        ? SLIDE_W - (isModern ? 2.05 : 2)
                        : SLIDE_W - 1.4,
                    h: textHeight,
                    fontFace: typography.content.fontFace,
                    fontSize: typography.content.fontSize,
                    color: COLORS.text,
                    breakLine: true,
                    margin: 0,
                }
            );

            y += textHeight;

            // -------- sub-items --------
            if (item.children && item.children.length) {
                const childChars = Math.max(10, charsPerLine - 8);
                item.children.forEach((child) => {
                    const childLines = Math.max(1, Math.ceil((child.text || "").length / childChars));
                    const childHeight = Math.max(0.28, childLines * 0.28);

                    currentSlide.addText(
                        [
                            { text: `${child.letter}) `, options: { bold: true, color: COLORS.text } },
                            { text: child.text, options: { color: COLORS.text } },
                        ],
                        {
                            x: 1.55,
                            y,
                            w: SLIDE_W - 2.2,
                            h: childHeight,
                            fontFace: typography.content.fontFace,
                            fontSize: typography.content.fontSize,
                            breakLine: true,
                            margin: 0,
                        }
                    );

                    y += childHeight + 0.08;
                });
            }

            y += 0.24;
            if (isNumbered) {
                itemNumber = itemNumberToShow + 1;
            }
            hasContentOnSlide = true;
            pointsOnSlide += 1;
        }
    });

    // ----------------------
    // CONCLUSIÓN
    // ----------------------
    if (includeConclusion && sermon.conclusion.length > 0) {

        const conclusionSlides = splitBulletItems(
            sermon.conclusion,
            slideFormat
        );

        conclusionSlides.forEach(({ items: itemsChunk, hideTitle }, index) => {

            const slide = pptx.addSlide();

            slide.background = {
                color: toPptxColor(slideBackground),
            };

            if (!hideTitle) {
                if (isTemplate) addTemplateHeader(slide);
                slide.addText(
                    "CONCLUSIÓN",
                    {
                        x: isTemplate ? 0.78 : isModern ? 0.7 : 0.5,
                        y: isTemplate ? 0.22 : isModern ? 0.42 : 0.3,
                        w: SLIDE_W - (isTemplate ? 1.56 : isModern ? 1.4 : 1),
                        h: isTemplate ? 0.75 : 0.4,
                        fontFace: typography.heading.fontFace,
                        fontSize: typography.heading.fontSize,
                        bold: !isTemplate,
                        color: COLORS.heading,
                        align: isTemplate ? "left" : isModern ? "center" : "left",
                    }
                );

                if (!isTemplate) slide.addShape("rect", {
                    x: isModern ? (SLIDE_W - 0.8) / 2 : 0.5,
                    y: isModern ? 1.02 : 0.9,
                    w: isModern ? 0.8 : SLIDE_W - 1,
                    h: isModern ? 0.05 : 0.03,
                    fill: { color: isModern ? COLORS.accent : COLORS.dark },
                    line: { color: isModern ? COLORS.accent : COLORS.dark },
                });
            }

            let y = hideTitle ? 0.35 : isTemplate ? 1.8 : isModern ? 1.3 : 1.15;

            itemsChunk.forEach(item => {

                if (item === null) {
                    y += 0.20;
                    return;
                }

                const contentText = [
                    item.text,
                    ...(item.children || []).map(
                        (child) => `${child.letter}) ${child.text}`
                    ),
                ].join("\n");

                const marker = item.bullet
                    ? {
                        text: "• ",
                        options: {
                            bold: true,
                            color: COLORS.marker,
                        },
                    }
                    : typeof item.number === "number"
                        ? {
                            text: `${item.number}. `,
                            options: {
                                bold: true,
                                color: COLORS.marker,
                            },
                        }
                        : null;

                addModernItemAccent(slide, 0.78, y, item.height);
                slide.addText(marker
                    ? [marker, { text: contentText, options: { color: COLORS.text } }]
                    : [{ text: contentText, options: { color: COLORS.text } }], {
                    x: isTemplate ? 0.78 : isModern ? 1.0 : 0.8,
                    y,
                    w: SLIDE_W - (isTemplate ? 1.56 : isModern ? 2 : 1.4),
                    h: item.height,
                    fontFace: typography.content.fontFace,
                    fontSize: typography.content.fontSize,
                    breakLine: true,
                    margin: 0,
                });

                y += item.height + 0.24;

            });

            addFooter(
                slide,
                `TEMA: ${sermon.title}`
            );

        });

    }

    await pptx.writeFile({
        fileName: `${fileName}.pptx`,
    });
}
