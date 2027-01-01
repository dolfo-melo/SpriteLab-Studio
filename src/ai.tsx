import { useState, useEffect } from "react";
import type { Asset, Project } from "./model";
import type { Change } from "./main";
import { imported, download, json } from "./render";
const templates = {
  Personagem:
    "Personagem original de beat em up 2.5D, render 3D pré-renderizado em sprite 2D, vista lateral três quartos, corpo inteiro, escala consistente, iluminação suave, fundo transparente ou cor sólida uniforme. Sem texto ou logotipos.",
  "Pose / animação":
    "Use o personagem de referência sem alterar rosto, roupas, proporções ou materiais. Produza poses sequenciais da ação indicada, câmera e iluminação fixas, enquadramento idêntico, pés alinhados, grade uniforme sem sobreposição, fundo transparente ou cor sólida.",
  Background:
    "Cenário original de Aramar, cidade litorânea brasileira fictícia, estilo 3D pré-renderizado 2.5D, câmera lateral com perspectiva elevada, plano jogável amplo, arquitetura tropical, luz cinematográfica, sem personagens, sem texto.",
  "Expandir cenário":
    "Continue a imagem de referência em ambos os lados com a mesma perspectiva, iluminação, arquitetura e altura do piso. Preserve o conteúdo original e crie continuidade visual sem emendas. Sem personagens ou texto.",
};
type Kind = keyof typeof templates;
export function AILab({
  p,
  change,
  asset,
  run,
}: {
  p: Project;
  change: Change;
  asset?: Asset;
  run: (fn: () => Promise<void>) => void;
}) {
  const [kind, setKind] = useState<Kind>("Personagem"),
    [detail, setDetail] = useState(""),
    [prompt, setPrompt] = useState(templates.Personagem),
    [endpoint, setEndpoint] = useState(""),
    [token, setToken] = useState(""),
    [include, setInclude] = useState(false),
    [consent, setConsent] = useState(false),
    [feedback, setFeedback] = useState("");
  useEffect(() => setConsent(false), [asset?.id]);
  const full = prompt + (detail.trim() ? "\nDetalhes: " + detail : "");
  return (
    <>
      <div className="sectionhead">
        <div>
          <h1>Assistente de criação</h1>
          <p>
            Prompts e referências para geração externa. Nenhum provedor
            obrigatório.
          </p>
        </div>
        <span className="tag">V0.3</span>
      </div>
      <label>
        Tipo de geração
        <select
          value={kind}
          onChange={(e) => {
            const k = e.target.value as Kind;
            setKind(k);
            setPrompt(templates[k]);
            setConsent(false);
          }}
        >
          {Object.keys(templates).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Prompt
        <textarea
          rows={5}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setConsent(false);
          }}
        />
      </label>
      <label>
        Detalhes específicos
        <textarea
          rows={3}
          value={detail}
          onChange={(e) => {
            setDetail(e.target.value);
            setConsent(false);
          }}
          placeholder="Ex.: protagonista de camisa branca, soco direto, 8 poses"
        />
      </label>
      {asset && (
        <div className="reference">
          <img src={asset.data} />
          <span>
            Referência selecionada
            <br />
            {asset.name}
          </span>
        </div>
      )}
      <div className="toolbar">
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(full);
              setFeedback("Prompt copiado");
            })
          }
        >
          Copiar prompt
        </button>
        <button
          onClick={() =>
            change((q) => ({ ...q, prompts: [...q.prompts, full] }))
          }
        >
          Salvar na biblioteca
        </button>
        <button
          onClick={() =>
            run(() =>
              download(
                json({ kind, prompt: full, referenceName: asset?.name }),
                "prompt.json",
              ),
            )
          }
        >
          Exportar prompt
        </button>
      </div>
      <div role="status">{feedback}</div>
      <h2>Prompts salvos</h2>
      {p.prompts.map((v, i) => (
        <div className="savedPrompt" key={i}>
          <button
            onClick={() => {
              setPrompt(v);
              setDetail("");
              setConsent(false);
            }}
          >
            {v.slice(0, 90)}…
          </button>
          <button
            onClick={() =>
              change((q) => ({
                ...q,
                prompts: q.prompts.filter((_, j) => i !== j),
              }))
            }
          >
            Excluir
          </button>
        </div>
      ))}
      <details>
        <summary>Conectar um servidor de geração (opcional)</summary>
        <p>
          Integração experimental: seu próprio endpoint HTTPS deve aceitar POST
          JSON e retornar PNG/JPG/WebP. O servidor precisa permitir CORS. Não
          fornecemos serviço ou créditos.
        </p>
        <label>
          URL do endpoint
          <input
            type="url"
            value={endpoint}
            placeholder="https://seu-servidor/gerar"
            onChange={(e) => {
              setEndpoint(e.target.value);
              setConsent(false);
            }}
          />
        </label>
        <label>
          Bearer token (opcional; apenas nesta sessão)
          <input
            type="password"
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              setConsent(false);
            }}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={include}
            disabled={!asset}
            onChange={(e) => {
              setInclude(e.target.checked);
              setConsent(false);
            }}
          />{" "}
          Enviar também a imagem de referência
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />{" "}
          Autorizo enviar o prompt e a referência (se marcada) a este servidor
          externo.
        </label>
        <button
          disabled={!consent || !endpoint}
          onClick={() =>
            run(async () => {
              const url = new URL(endpoint);
              if (url.protocol !== "https:" || url.username || url.password)
                throw Error("Use endpoint HTTPS sem credenciais na URL.");
              const r = await fetch(url, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...(token ? { Authorization: "Bearer " + token } : {}),
                },
                body: JSON.stringify({
                  kind,
                  prompt: full,
                  ...(include && asset ? { reference: asset.data } : {}),
                }),
                signal: AbortSignal.timeout(120000),
                redirect: "error",
              });
              if (!r.ok) throw Error("Servidor respondeu " + r.status);
              const b = await r.blob();
              const a = await imported(
                new File(
                  [b],
                  "gerado-" +
                    Date.now() +
                    "." +
                    (b.type === "image/jpeg"
                      ? "jpg"
                      : b.type === "image/webp"
                        ? "webp"
                        : "png"),
                  { type: b.type },
                ),
              );
              change((q) => ({ ...q, assets: [...q.assets, a] }));
              setFeedback("Imagem recebida e adicionada à biblioteca.");
              setConsent(false);
            })
          }
        >
          Enviar solicitação
        </button>
      </details>
    </>
  );
}
