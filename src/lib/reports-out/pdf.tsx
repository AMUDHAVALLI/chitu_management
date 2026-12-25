import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import path from "node:path";
import { formatINR } from "@/lib/calc/money";
import type { Cell, ColumnType, Report } from "./model";

// Noto Sans has the rupee sign; the Tamil font covers names written in Tamil.
const font = (file: string) => path.join(process.cwd(), "assets", "fonts", file);
for (const [family, name] of [["Noto", "NotoSans"], ["NotoTamil", "NotoSansTamil"]]) {
  Font.register({
    family,
    fonts: [
      { src: font(`${name}_400Regular.ttf`) },
      { src: font(`${name}_700Bold.ttf`), fontWeight: "bold" },
    ],
  });
}
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: ["Noto", "NotoTamil"] },
  title: { fontSize: 14, fontWeight: "bold" },
  heading: { fontSize: 10, fontWeight: "bold", marginTop: 12, marginBottom: 4 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#bbb", paddingVertical: 2 },
  bold: { fontWeight: "bold" },
  cell: { paddingHorizontal: 2 },
});

const show = (value: Cell, type: ColumnType) =>
  value === null ? "" : type === "money" && typeof value === "number" ? formatINR(value) : String(value);

export function toPdf(report: Report): Promise<Buffer> {
  const wide = report.sections.some((s) => s.columns.length > 7);
  return renderToBuffer(
    <Document title={report.title}>
      <Page size="A4" orientation={wide ? "landscape" : "portrait"} style={styles.page}>
        <Text style={styles.title}>{report.title}</Text>
        <Text>{report.subtitle}</Text>
        <View style={{ marginTop: 8 }}>
          {report.summary.map((item) => (
            <Text key={item.label}>
              {item.label}: <Text style={styles.bold}>{show(item.value, item.type)}</Text>
            </Text>
          ))}
        </View>
        {report.sections.map((section) => {
          const total = section.columns.reduce((s, c) => s + c.width, 0);
          const line = (cells: Cell[], key: string | number, options: { bold?: boolean; header?: boolean } = {}) => (
            <View key={key} style={[styles.row, options.bold ? styles.bold : {}]} wrap={false}>
              {section.columns.map((column, i) => (
                <Text
                  key={column.label}
                  style={[
                    styles.cell,
                    { width: `${(column.width / total) * 100}%`, textAlign: column.type === "money" ? "right" : "left" },
                  ]}
                >
                  {show(cells[i] ?? null, options.header ? "text" : column.type)}
                </Text>
              ))}
            </View>
          );
          return (
            <View key={section.heading}>
              <Text style={styles.heading}>{section.heading}</Text>
              {line(section.columns.map((c) => c.label), "head", { bold: true, header: true })}
              {section.rows.map((row, i) => line(row, i))}
              {section.total && line(section.total, "total", { bold: true })}
            </View>
          );
        })}
      </Page>
    </Document>,
  );
}
