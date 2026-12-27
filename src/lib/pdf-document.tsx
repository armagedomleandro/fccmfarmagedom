import { readFile } from "node:fs/promises";
import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 42, paddingHorizontal: 38, fontSize: 10,
    fontFamily: "Helvetica", color: "#20212a" },
  header: { flexDirection: "row", alignItems: "center", borderBottomWidth: 2,
    borderBottomColor: "#dc762f", paddingBottom: 12, marginBottom: 18 },
  logo: { width: 110, height: 43, objectFit: "contain", marginRight: 16 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  subtitle: { fontSize: 11, color: "#56515b" },
  section: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 15, marginBottom: 8 },
  line: { marginBottom: 6, lineHeight: 1.4 },
  small: { fontSize: 8.5, lineHeight: 1.5 },
  row: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: "#d3d1d6",
    paddingVertical: 6, alignItems: "flex-start" },
  cellBib: { width: "10%" }, cellName: { width: "35%" }, cellTrainer: { width: "35%" },
  cellPoints: { width: "20%" },
  signature: { marginTop: 35, paddingTop: 6, borderTopWidth: 0.7, borderTopColor: "#777",
    width: "47%", textAlign: "center" },
  footer: { position: "absolute", bottom: 19, left: 38, right: 38,
    fontSize: 8, color: "#6c6670" },
});

async function brandLogo(brand: string) {
  const name = brand.toLowerCase().includes("armaged") ? "armageddon.png" : "fccmf.png";
  const bytes = await readFile(path.join(process.cwd(), "public", "assets", name));
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

export type RegistrationPdf = {
  brand: string; eventName: string; eventDate: string; venue: string; registrationId: string;
  athlete: string; birthDate: string; trainer: string; bib: string; categories: string[];
  createdAt: string; cancellationUntil: string; signed: boolean; guardian?: string;
};

export async function renderRegistrationPdf(data: RegistrationPdf) {
  const logo = await brandLogo(data.brand);
  return renderToBuffer(<Document title={`Ficha de inscrição - ${data.athlete}`}>
    <Page size="A4" style={styles.page}>
      <View style={styles.header}><Image src={logo} style={styles.logo} />
        <View><Text style={styles.title}>Ficha individual de inscrição</Text><Text style={styles.subtitle}>{data.eventName}</Text></View></View>
      <Text style={styles.line}>Inscrição: {data.registrationId}</Text>
      <Text style={styles.line}>Confirmada em: {data.createdAt}</Text>
      <Text style={styles.line}>Assinatura conferida: {data.signed ? "Sim" : "Pendente"}</Text>
      <Text style={styles.section}>Atleta e evento</Text>
      <Text style={styles.line}>Atleta: {data.athlete}</Text>
      <Text style={styles.line}>Nascimento: {data.birthDate}</Text>
      <Text style={styles.line}>Evento: {data.eventDate} — {data.venue}</Text>
      <Text style={styles.line}>Treinador: {data.trainer}</Text>
      <Text style={styles.line}>Número: {data.bib}</Text>
      <Text style={styles.section}>Categorias inscritas</Text>
      {data.categories.map((category, index) => <Text key={index} style={styles.line}>{index + 1}. {category}</Text>)}
      <Text style={styles.section}>Cancelamento</Text>
      <Text style={styles.small}>A organização recebe pedidos de cancelamento em até sete dias corridos da confirmação desta inscrição. Prazo desta ficha: {data.cancellationUntil}. O pedido deve ser comunicado à organização e protocolado no sistema. Pedidos posteriores também serão registrados para análise.</Text>
      <Text style={[styles.small, { marginTop: 8 }]}>Em contratações feitas fora do estabelecimento comercial, inclusive pela internet ou telefone, aplica-se o direito de arrependimento do art. 49 do Código de Defesa do Consumidor, observado o marco legal de contagem e a restituição legal dos valores eventualmente pagos. Esta política não limita outros direitos do consumidor.</Text>
      <Text style={[styles.line, { marginTop: 20 }]}>Declaro que os dados acima correspondem à minha inscrição e que recebi as informações sobre cancelamento.</Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }} wrap={false}>
        <Text style={styles.signature}>Assinatura do atleta</Text>
        {data.guardian && <Text style={styles.signature}>Responsável: {data.guardian}</Text>}
      </View>
      <Text style={[styles.line, { marginTop: 20 }]}>Local e data: _____________________________________________</Text>
      <Text style={styles.footer}>Via para conferência e assinatura. Guarde esta ficha assinada com os documentos do evento.</Text>
    </Page>
  </Document>);
}

export type SheetPdf = {
  brand: string; eventName: string; eventDate: string; category: string;
  version?: number; contentHash?: string; generatedAt: string;
  rows: { bib: number; name: string; trainerName: string; points: string }[];
};

export async function renderSheetPdf(data: SheetPdf) {
  const logo = await brandLogo(data.brand);
  return renderToBuffer(<Document title={`Súmula - ${data.category}`}>
    <Page size="A4" orientation="landscape" style={styles.page}>
      <View style={styles.header}><Image src={logo} style={styles.logo} />
        <View><Text style={styles.title}>Súmula {data.version ? `— versão ${data.version}` : "— prévia"}</Text>
          <Text style={styles.subtitle}>{data.eventName} | {data.category}</Text></View></View>
      <Text style={styles.line}>Data do evento: {data.eventDate}</Text>
      <Text style={styles.line}>Árbitro: ____________________      Assinatura: ____________________</Text>
      <View style={[styles.row, { fontFamily: "Helvetica-Bold", marginTop: 12 }]} fixed>
        <Text style={styles.cellBib}>Nº</Text><Text style={styles.cellName}>Atleta</Text>
        <Text style={styles.cellTrainer}>Treinador</Text><Text style={styles.cellPoints}>Pontuação</Text>
      </View>
      {data.rows.map((row) => <View key={row.bib} style={styles.row} wrap={false}>
        <Text style={styles.cellBib}>{row.bib}</Text><Text style={styles.cellName}>{row.name}</Text>
        <Text style={styles.cellTrainer}>{row.trainerName}</Text><Text style={styles.cellPoints}>{row.points}</Text>
      </View>)}
      <Text style={styles.footer}>{data.version ? `Versão ${data.version} · SHA-256 ${data.contentHash}` : "PRÉVIA — NÃO É RESULTADO OFICIAL"} · {data.generatedAt}</Text>
    </Page>
  </Document>);
}
