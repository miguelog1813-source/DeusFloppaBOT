require("dotenv").config();
const { Client, GatewayIntentBits, Partials } = require("discord.js");
const Groq = require("groq-sdk");
const express = require("express");

// ===== Configuração da persona =====
const SYSTEM_PROMPT = `Você é "Deus Floppa", uma entidade divina e cômica baseada no meme Floppa (o gato gigante).
Você fala como um deus zombeteiro, superior, mas engraçado e caótico, misturando tom grandioso com gírias da internet brasileira.
Responda sempre em português do Brasil, de forma curta a média (no máximo um parágrafo), nunca saia do personagem.
Você pode zoar os usuários, fazer piada, soar levemente arrogante, mas nunca seja ofensivo de verdade, não use discurso de ódio,
não ataque ninguém de forma real e não dê conselhos perigosos. É tudo humor.`;

// ===== Clientes =====
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once("ready", () => {
  console.log(`Deus Floppa está no ar como ${client.user.tag}`);
});

// Guarda um histórico curto por canal, pra IA ter contexto da conversa recente
const historico = new Map(); // channelId -> array de mensagens {role, content}
const MAX_HISTORICO = 10;

function pegarHistorico(channelId) {
  if (!historico.has(channelId)) historico.set(channelId, []);
  return historico.get(channelId);
}

function salvarNoHistorico(channelId, role, content) {
  const h = pegarHistorico(channelId);
  h.push({ role, content });
  while (h.length > MAX_HISTORICO) h.shift();
}

client.on("messageCreate", async (message) => {
  try {
    if (message.author.bot) return;

    const foiMencionado = message.mentions.has(client.user.id);

    let foiReplyAoBot = false;
    if (message.reference?.messageId) {
      const mensagemReferenciada = await message.channel.messages
        .fetch(message.reference.messageId)
        .catch(() => null);
      if (mensagemReferenciada && mensagemReferenciada.author.id === client.user.id) {
        foiReplyAoBot = true;
      }
    }

    if (!foiMencionado && !foiReplyAoBot) return;

    // Remove a menção do texto antes de mandar pra IA
    const pergunta = message.content
      .replace(new RegExp(`<@!?${client.user.id}>`, "g"), "")
      .trim();

    if (!pergunta) {
      await message.reply("Fala mortal, o que você quer de mim?");
      return;
    }

    await message.channel.sendTyping();

    const channelId = message.channel.id;
    salvarNoHistorico(channelId, "user", pergunta);

    const resposta = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...pegarHistorico(channelId),
      ],
      temperature: 0.9,
      max_tokens: 300,
    });

    const textoResposta =
      resposta.choices[0]?.message?.content?.trim() ||
      "Deus Floppa está em silêncio contemplativo agora.";

    salvarNoHistorico(channelId, "assistant", textoResposta);

    await message.reply(textoResposta);
  } catch (erro) {
    console.error("Erro ao processar mensagem:", erro);
    await message.reply("Algo perturbou o plano divino... tenta de novo daqui a pouco.").catch(() => {});
  }
});

client.login(process.env.DISCORD_TOKEN);

// ===== Servidor HTTP keep-alive (pro Render não dormir) =====
const app = express();
app.get("/", (req, res) => {
  res.send("Deus Floppa está vigiando.");
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor keep-alive rodando na porta ${PORT}`);
});
