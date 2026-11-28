// Build editable Word and vector PDF files.
(function () {
  "use strict";

  const A4_HEIGHT = 297;
  const PAGE_LEFT = 24.7;
  const PAGE_TOP = 12.5;
  const PAGE_WIDTH = 160.6;
  const COURSE_LABEL_RATIO = 0.23;
  const DOCUMENT_FONT = "Times New Roman";
  const PDF_FONT = "times";
  const DOCX_PAGE = {
    width: 11906,
    height: 16838,
    margin: { top: 360, right: 1440, bottom: 360, left: 1440 }
  };
  const DOCX_SPACING = {
    afterHeader: 120,
    afterCourse: 120,
    afterEvaluation: 300
  };
  const NO_BORDERS = {
    top: { style: "nil", size: 0, color: "FFFFFF" },
    bottom: { style: "nil", size: 0, color: "FFFFFF" },
    left: { style: "nil", size: 0, color: "FFFFFF" },
    right: { style: "nil", size: 0, color: "FFFFFF" },
    insideHorizontal: { style: "nil", size: 0, color: "FFFFFF" },
    insideVertical: { style: "nil", size: 0, color: "FFFFFF" }
  };
  const GRID_BORDERS = {
    top: { style: "single", size: 4, color: "000000" },
    bottom: { style: "single", size: 4, color: "000000" },
    left: { style: "single", size: 4, color: "000000" },
    right: { style: "single", size: 4, color: "000000" },
    insideHorizontal: { style: "single", size: 4, color: "000000" },
    insideVertical: { style: "single", size: 4, color: "000000" }
  };

  function getText(id) {
    return document.getElementById(id).textContent.trim();
  }

  function fileName(extension) {
    const name = getText("doc-student-name")
      .replace(/^Name:\s*/, "")
      .replace(/[^\w-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "student";
    const assignment = document.querySelector("#assignment-form [name='assignment']").value;
    return `BCA_Assignment_${assignment}_Front_Page_${name}.${extension}`;
  }

  function getLogoData() {
    const image = document.querySelector(".doc-logo-cell img");
    if (!image.complete || !image.naturalWidth) {
      throw new Error("The university logo is not ready.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the university logo.");
    context.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function drawText(pdf, text, x, y, width, height, size, bold, align) {
    const padding = 1.4;
    const maxWidth = Math.max(2, width - padding * 2);
    pdf.setTextColor(0, 0, 0);
    let fontSize = size;
    let lines;
    let lineHeight;
    // Keep long variable text within the fixed-size rows of the source document.
    do {
      pdf.setFont(PDF_FONT, bold ? "bold" : "normal");
      pdf.setFontSize(fontSize);
      lines = pdf.splitTextToSize(text || " ", maxWidth);
      lineHeight = fontSize * 0.3528 * 1.15;
      if (lines.length * lineHeight <= height - 1.4) break;
      fontSize -= 0.5;
    } while (fontSize >= 6);
    if (lines.length * lineHeight > height - 1.4) {
      throw new Error("Some text is too long to fit in the front-page table.");
    }
    const firstBaseline = y + (height - lines.length * lineHeight) / 2 + lineHeight * 0.78;
    const textX = align === "center" ? x + width / 2 : x + padding;
    pdf.text(lines, textX, firstBaseline, {
      align: align || "left",
      lineHeightFactor: 1.15,
      maxWidth
    });
  }

  function drawGrid(pdf, x, y, widths, heights) {
    const totalWidth = widths.reduce((sum, width) => sum + width, 0);
    const totalHeight = heights.reduce((sum, height) => sum + height, 0);
    const right = x + totalWidth;
    const bottom = y + totalHeight;
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.25);
    pdf.rect(x, y, totalWidth, totalHeight);
    let position = x;
    widths.slice(0, -1).forEach((width) => {
      position += width;
      pdf.line(position, y, position, bottom);
    });
    position = y;
    heights.slice(0, -1).forEach((height) => {
      position += height;
      pdf.line(x, position, right, position);
    });
  }

  function drawEvaluationGrid(pdf, x, y, widths, heights) {
    const columnPositions = [x];
    const rowPositions = [y];
    widths.forEach((width) => columnPositions.push(columnPositions[columnPositions.length - 1] + width));
    heights.forEach((height) => rowPositions.push(rowPositions[rowPositions.length - 1] + height));

    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.25);
    pdf.rect(x, y, columnPositions[columnPositions.length - 1] - x, rowPositions[rowPositions.length - 1] - y);

    columnPositions.slice(1, -1).forEach((position) => {
      pdf.line(position, rowPositions[1], position, rowPositions[7]);
    });

    pdf.line(x, rowPositions[1], columnPositions[columnPositions.length - 1], rowPositions[1]);
    pdf.line(x, rowPositions[2], columnPositions[columnPositions.length - 1], rowPositions[2]);

    for (let row = 3; row < 7; row += 1) {
      pdf.line(columnPositions[2], rowPositions[row], columnPositions[3], rowPositions[row]);
      pdf.line(columnPositions[4], rowPositions[row], columnPositions[5], rowPositions[row]);
    }

    pdf.line(x, rowPositions[7], columnPositions[columnPositions.length - 1], rowPositions[7]);
    pdf.line(x, rowPositions[8], columnPositions[columnPositions.length - 1], rowPositions[8]);
  }

  function createPdf(JsPDF) {
    const pdf = new JsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
      precision: 16
    });
    pdf.setProperties({ title: "BCA Assignment Front Page", subject: "Integral University assignment" });

    const logo = getLogoData();
    const logoWidth = 22.86;
    const headerColumn = PAGE_WIDTH * 0.164;
    pdf.addImage(logo, "PNG", PAGE_LEFT + (headerColumn - logoWidth) / 2, PAGE_TOP, logoWidth, logoWidth);
    const headerCenter = PAGE_LEFT + headerColumn + (PAGE_WIDTH - headerColumn) / 2;
    pdf.setTextColor(0, 0, 0);
    pdf.setFont(PDF_FONT, "normal");
    pdf.setFontSize(18);
    pdf.text("INTEGRAL UNIVERSITY, LUCKNOW", headerCenter, 17.4, { align: "center" });
    pdf.setFont(PDF_FONT, "bold");
    pdf.setFontSize(16);
    pdf.text("DEPARTMENT OF COMPUTER APPLICATION", headerCenter, 23.2, { align: "center" });
    pdf.setFontSize(14);
    pdf.text(getText("doc-assignment-title"), headerCenter, 28.7, { align: "center" });
    pdf.setFontSize(12);
    pdf.text(document.querySelector(".doc-session").textContent.trim(), headerCenter, 34, { align: "center" });

    const courseX = PAGE_LEFT;
    const courseY = 41.5;
    const courseWidths = [PAGE_WIDTH * COURSE_LABEL_RATIO, PAGE_WIDTH * (1 - COURSE_LABEL_RATIO)];
    const courseHeights = [6.5, 13, 11.1];
    drawGrid(pdf, courseX, courseY, courseWidths, courseHeights);
    drawText(pdf, "(To be filled by the student)", courseX, courseY, PAGE_WIDTH, courseHeights[0], 11, true, "center");
    drawText(pdf, "COURSE NAME", courseX, courseY + courseHeights[0], courseWidths[0], courseHeights[1], 11, true);
    drawText(pdf, getText("doc-course-name"), courseX + courseWidths[0], courseY + courseHeights[0], courseWidths[1], courseHeights[1], 11, false);
    drawText(pdf, "COURSE CODE", courseX, courseY + courseHeights[0] + courseHeights[1], courseWidths[0], courseHeights[2], 11, true);
    drawText(pdf, getText("doc-course-code"), courseX + courseWidths[0], courseY + courseHeights[0] + courseHeights[1], courseWidths[1], courseHeights[2], 11, false);

    const evalX = PAGE_LEFT;
    const evalY = courseY + courseHeights.reduce((sum, height) => sum + height, 0) + 4;
    const sourceWidths = [1982, 1762, 1797, 2032, 1747];
    const evalWidths = sourceWidths.map((width) => PAGE_WIDTH * width / 9320);
    const rowHeights = [9.35, 21.2, 7.6, 7.6, 8.05, 8.05, 7.6, 10.2, 9.25];
    const evalHeight = rowHeights.reduce((sum, height) => sum + height, 0);
    drawEvaluationGrid(pdf, evalX, evalY, evalWidths, rowHeights);
    pdf.setFont(PDF_FONT, "bold");
    pdf.setFontSize(11);
    pdf.text("(To be evaluated by the teacher)", evalX + PAGE_WIDTH / 2, evalY + 6, { align: "center" });

    const headers = ["Section", "Question No.", "Part", "Max Marks of each Question", "Obtained Marks"];
    let x = evalX;
    headers.forEach((header, index) => {
      drawText(pdf, header, x, evalY + rowHeights[0], evalWidths[index], rowHeights[1], 10, true, "center");
      x += evalWidths[index];
    });

    const bodyY = evalY + rowHeights[0] + rowHeights[1];
    const sectionWidth = evalWidths[0];
    const questionWidth = evalWidths[1];
    const partLabels = ["(a)", "(b)", "(c)", "(d)", "(e)"];
    const partHeights = rowHeights.slice(2, 7);
    drawText(pdf, "A", evalX, bodyY, sectionWidth, partHeights.reduce((sum, height) => sum + height, 0), 16, true, "center");
    drawText(pdf, "1", evalX + sectionWidth, bodyY, questionWidth, partHeights.reduce((sum, height) => sum + height, 0), 16, true, "center");
    let partY = bodyY;
    partLabels.forEach((label, index) => {
      drawText(pdf, label, evalX + sectionWidth + questionWidth, partY, evalWidths[2], partHeights[index], 11, false, "center");
      partY += partHeights[index];
    });

    const totalsY = bodyY + partHeights.reduce((sum, height) => sum + height, 0);
    drawText(pdf, "Total marks in figures:", evalX, totalsY, PAGE_WIDTH, rowHeights[7], 11, true);
    drawText(pdf, "Total marks in words:", evalX, totalsY + rowHeights[7], PAGE_WIDTH, rowHeights[8], 11, true);

    const submitX = PAGE_LEFT;
    const submitY = evalY + evalHeight + 14.6;
    const submitWidths = [PAGE_WIDTH * 0.6154, PAGE_WIDTH * 0.3846];
    const submitHeights = [10, 6.7, 10, 10, 10, 10, 10, 10];
    const leftValues = [
      "(To be filled by the student)",
      "Submitted By",
      getText("doc-student-name"),
      getText("doc-enrollment"),
      getText("doc-roll"),
      getText("doc-program"),
      getText("doc-year-semester"),
      getText("doc-group")
    ];
    const rightValues = [
      "",
      "Submitted To",
      "Name of Faculty:",
      getText("doc-faculty-name"),
      getText("doc-designation"),
      "",
      "",
      ""
    ];
    let rowY = submitY;
    leftValues.forEach((value, index) => {
      const heading = index === 1;
      const note = index === 0;
      drawText(pdf, value, submitX, rowY, submitWidths[0], submitHeights[index], 11, true, note || heading ? "center" : "left");
      drawText(pdf, rightValues[index], submitX + submitWidths[0], rowY, submitWidths[1], submitHeights[index], 11, true, heading ? "center" : "left");
      rowY += submitHeights[index];
    });
    if (rowY > A4_HEIGHT - 8 || submitY < evalY + evalHeight) {
      throw new Error("The front page does not fit on one A4 page.");
    }
    return pdf;
  }

  function createParagraph(Docx, text, options) {
    const settings = options || {};
    return new Docx.Paragraph({
      alignment: settings.alignment || Docx.AlignmentType.START,
      spacing: { before: 0, after: 0, line: 240 },
      children: [new Docx.TextRun({
        text: text || " ",
        bold: Boolean(settings.bold),
        font: DOCUMENT_FONT,
        size: settings.size || 22
      })]
    });
  }

  function createCell(Docx, text, width, options) {
    const settings = options || {};
    const children = settings.image
      ? [new Docx.Paragraph({
        alignment: Docx.AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [new Docx.ImageRun({
          data: settings.image,
          transformation: { width: 87, height: 87 }
        })]
      })]
      : [createParagraph(Docx, text, settings)];
    return new Docx.TableCell({
      width: { size: width, type: Docx.WidthType.DXA },
      children,
      ...(settings.columnSpan ? { columnSpan: settings.columnSpan } : {}),
      ...(settings.rowSpan ? { rowSpan: settings.rowSpan } : {}),
      verticalAlign: Docx.VerticalAlign.CENTER,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      borders: settings.noBorders ? NO_BORDERS : GRID_BORDERS
    });
  }

  function createTable(Docx, rows, widths, borders) {
    return new Docx.Table({
      rows,
      width: { size: widths.reduce((sum, width) => sum + width, 0), type: Docx.WidthType.DXA },
      columnWidths: widths,
      layout: Docx.TableLayoutType.FIXED,
      borders: borders || GRID_BORDERS
    });
  }

  function createDocx(Docx, logoBytes) {
    const contentWidth = 9026;
    const headerWidths = [1480, contentWidth - 1480];
    const courseWidths = [Math.round(contentWidth * COURSE_LABEL_RATIO), contentWidth - Math.round(contentWidth * COURSE_LABEL_RATIO)];
    const evalWidths = [1920, 1707, 1741, 1970, contentWidth - 1920 - 1707 - 1741 - 1970];
    const submitWidths = [5555, contentWidth - 5555];
    const image = Uint8Array.from(atob(logoBytes.split(",")[1]), (character) => character.charCodeAt(0));
    const row = (cells, height) => new Docx.TableRow({
      children: cells,
      height: { value: height, rule: Docx.HeightRule.ATLEAST },
      cantSplit: true
    });
    const cell = (text, width, options) => createCell(Docx, text, width, options);
    const spacer = (after) => new Docx.Paragraph({
      children: [],
      spacing: { before: 0, after, line: 120, lineRule: Docx.LineRuleType.EXACT }
    });

    const header = createTable(Docx, [
      row([
        cell("", headerWidths[0], { image, noBorders: true }),
        new Docx.TableCell({
          width: { size: headerWidths[1], type: Docx.WidthType.DXA },
          children: [
            createParagraph(Docx, "INTEGRAL UNIVERSITY, LUCKNOW", { size: 36, alignment: Docx.AlignmentType.CENTER }),
            createParagraph(Docx, "DEPARTMENT OF COMPUTER APPLICATION", { size: 32, bold: true, alignment: Docx.AlignmentType.CENTER }),
            createParagraph(Docx, getText("doc-assignment-title"), { size: 28, bold: true, alignment: Docx.AlignmentType.CENTER }),
            createParagraph(Docx, document.querySelector(".doc-session").textContent.trim(), { size: 24, bold: true, alignment: Docx.AlignmentType.CENTER })
          ],
          verticalAlign: Docx.VerticalAlign.CENTER,
          borders: NO_BORDERS,
          margins: { top: 0, bottom: 0, left: 80, right: 80 }
        })
      ], 1250)
    ], headerWidths, NO_BORDERS);

    const course = createTable(Docx, [
      row([cell("(To be filled by the student)", contentWidth, { bold: true, alignment: Docx.AlignmentType.CENTER, columnSpan: 2 })], 368),
      row([cell("COURSE NAME", courseWidths[0], { bold: true }), cell(getText("doc-course-name"), courseWidths[1])], 738),
      row([cell("COURSE CODE", courseWidths[0], { bold: true }), cell(getText("doc-course-code"), courseWidths[1])], 630)
    ], courseWidths);

    const labels = ["Section", "Question No.", "Part", "Max Marks of each Question", "Obtained Marks"];
    const evaluationRows = [
      row([cell("(To be evaluated by the teacher)", contentWidth, { bold: true, alignment: Docx.AlignmentType.CENTER, columnSpan: 5 })], 530),
      row(labels.map((label, index) => cell(label, evalWidths[index], { bold: true, alignment: Docx.AlignmentType.CENTER })), 1201),
      row([
        cell("A", evalWidths[0], { bold: true, size: 32, alignment: Docx.AlignmentType.CENTER, rowSpan: 5 }),
        cell("1", evalWidths[1], { bold: true, size: 32, alignment: Docx.AlignmentType.CENTER, rowSpan: 5 }),
        cell("(a)", evalWidths[2], { alignment: Docx.AlignmentType.CENTER }),
        cell("", evalWidths[3], { rowSpan: 5 }),
        cell("", evalWidths[4])
      ], 431),
      ...["(b)", "(c)", "(d)", "(e)"].map((part, index) => row([
        cell(part, evalWidths[2], { alignment: Docx.AlignmentType.CENTER }),
        cell("", evalWidths[4])
      ], [431, 456, 456, 431][index])),
      row([cell("Total marks in figures:", contentWidth, { bold: true, columnSpan: 5 })], 579),
      row([cell("Total marks in words:", contentWidth, { bold: true, columnSpan: 5 })], 525)
    ];
    const evaluation = createTable(Docx, evaluationRows, evalWidths);

    const submissionRowHeights = [420, 330, 432, 432, 432, 432, 432, 432];
    const submission = createTable(Docx, [
      row([
        cell("(To be filled by the student)", submitWidths[0], { bold: true, alignment: Docx.AlignmentType.CENTER, noBorders: true }),
        cell("", submitWidths[1], { noBorders: true })
      ], submissionRowHeights[0]),
      row([
        cell("Submitted By", submitWidths[0], { bold: true, size: 24, alignment: Docx.AlignmentType.CENTER, noBorders: true }),
        cell("Submitted To", submitWidths[1], { bold: true, size: 24, alignment: Docx.AlignmentType.CENTER, noBorders: true })
      ], submissionRowHeights[1]),
      ...[
        [getText("doc-student-name"), "Name of Faculty:"],
        [getText("doc-enrollment"), getText("doc-faculty-name")],
        [getText("doc-roll"), getText("doc-designation")],
        [getText("doc-program"), ""],
        [getText("doc-year-semester"), ""],
        [getText("doc-group"), ""]
      ].map(([left, right]) => row([
        cell(left, submitWidths[0], { bold: true, size: 24, noBorders: true }),
        cell(right, submitWidths[1], { bold: true, size: 24, noBorders: true })
      ], submissionRowHeights[2]))
    ], submitWidths, NO_BORDERS);

    return new Docx.Document({
      sections: [{
        properties: {
          page: {
            size: { width: DOCX_PAGE.width, height: DOCX_PAGE.height },
            margin: DOCX_PAGE.margin
          }
        },
        children: [
          header,
          spacer(DOCX_SPACING.afterHeader),
          course,
          spacer(DOCX_SPACING.afterCourse),
          evaluation,
          spacer(DOCX_SPACING.afterEvaluation),
          submission
        ]
      }]
    });
  }

  window.FrontPageExport = { createPdf, createDocx, fileName, getLogoData };
})();
