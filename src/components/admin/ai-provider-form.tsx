"use client";

import { useId, useState, useTransition } from "react";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { PhoneRow, PhoneRows } from "@/components/admin/phone-row";
import { Select } from "@/components/admin/ui/field";
import {
  AI_PROVIDERS,
  AI_WORKS,
  DEFAULT_MIN_SIMILARITY,
  IMAGE_QUALITIES,
  keySources,
  providerInfo,
  type AiEndpoint,
  type AiProviderId,
  type AiProviderInfo,
  type AiWork,
  type ImageQuality,
  type KeySource,
} from "@/lib/ai-provider";
import type { VisionCheck } from "@/lib/ai-vision";
import { fillWords } from "@/lib/admin-fill";

import { useAdminText } from "./admin-text";

/** A provider's saved settings as the form shows them: never the key. */
export type AiFormSettings = {
  provider: AiProviderId;
  baseUrl: string | null;
  apiKeyHint: string;
  embeddingModel: string | null;
  textModel: string | null;
  visionModel: string | null;
  transcriptionModel: string | null;
  speechModel: string | null;
  speechVoice: string | null;
  imageModel: string | null;
  /** The model that edits a library picture (D349), from the same provider and key as the picture model. */
  imageEditModel?: string | null;
  imageProvider: AiProviderId | null;
  imageBaseUrl: string | null;
  imageApiKeyHint: string | null;
  imageQuality: ImageQuality | null;
  liveModel: string | null;
  liveVoice: string | null;
  liveProvider: AiProviderId | null;
  liveBaseUrl: string | null;
  liveApiKeyHint: string | null;
  minSimilarity: number;
  embeddingEuOnly: boolean;
  textEuOnly: boolean;
  zeroDataRetention: boolean;
  fallbackModels?: string[];
  /** Search by meaning and the voice from another provider (D959), with their keys' hints; null: the main provider. */
  searchProvider?: AiProviderId | null;
  searchApiKeyHint?: string | null;
  voiceProvider?: AiProviderId | null;
  voiceApiKeyHint?: string | null;
  /** Each type of text work's own model, from another provider where one is named (D959). */
  works?: Partial<Record<AiWork, { provider: AiProviderId | null; model: string; apiKeyHint: string | null }>>;
  enabled: boolean;
};

const field = "min-h-10 rounded-md border border-line bg-card px-3 font-normal";

/** Where pictures and the live voice may come from: every provider but one that offers only text (Anthropic, D958). */
const ELSEWHERE = AI_PROVIDERS.filter((p) => !p.onlyText);
/** Where search and the voice may come from (D959): those, each at its own address (an API of your own is the main provider). */
const ROUTED = ELSEWHERE.filter((p) => p.id !== "custom");
/** Where a type of text work may come from (D959): every provider with text models at its own address, Anthropic among them. */
const TEXT_FROM = AI_PROVIDERS.filter((p) => p.id !== "custom");

/** A saved part's key as `keySources()` reads it: where it goes and its hint. */
const savedAt = (provider: AiProviderId | null | undefined, baseUrl: string | null | undefined, hint: string | null | undefined) =>
  provider && hint ? { provider, baseUrl: baseUrl ?? null, hint } : null;
const endpoint = (provider: AiProviderId | "", baseUrl: string | null = null): AiEndpoint | null => (provider ? { provider, baseUrl } : null);

/**
 * Chooses an AI provider and its models (D73), for Kaizen or for one store:
 * the same form, given its own save action. Known providers fill in their
 * address; any model the provider offers can be typed.
 */
export function AiProviderForm({
  action,
  settings,
  submitLabel,
  checkVision,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  settings: AiFormSettings | null;
  submitLabel?: string;
  /** Tries a model with the saved provider and key to see whether it looks at pictures (D163); without it the form has no check. */
  checkVision?: (model: string) => Promise<AiVisionCheckResult>;
}) {
  const id = useId();
  const w = useAdminText("settingsAi").ai.form;
  const save = useAdminText("settingsAi").common.save;
  const [provider, setProvider] = useState<AiProviderId>(settings?.provider ?? "gateway");
  const info = providerInfo(provider);
  const saved = settings && settings.provider === provider ? settings : null;
  // Where pictures and the live voice come from when no other provider is chosen: this one, or none from one that offers only text.
  const above = fillWords(info.onlyText ? w.noneAbove : w.providerAbove, { provider: info.name });
  const keptKey = saved?.apiKeyHint ?? null;
  // Pictures (D92) may come from another provider, with its own key.
  const [imageProvider, setImageProvider] = useState<AiProviderId | "">(settings?.imageProvider ?? "");
  const imageInfo = providerInfo(imageProvider || provider);
  // The live voice (D105) likewise.
  const [liveProvider, setLiveProvider] = useState<AiProviderId | "">(settings?.liveProvider ?? "");
  const liveInfo = providerInfo(liveProvider || provider);
  const liveSaved = settings && (settings.liveProvider ?? "") === liveProvider;
  // Search by meaning and the voice (D959) may come from another provider too; each type of text work may have its own model.
  const [searchProvider, setSearchProvider] = useState<AiProviderId | "">(settings?.searchProvider ?? "");
  const searchInfo = providerInfo(searchProvider || provider);
  const searchSaved = settings && (settings.searchProvider ?? "") === searchProvider && (searchProvider || settings.provider === provider) ? settings : null;
  const [voiceProvider, setVoiceProvider] = useState<AiProviderId | "">(settings?.voiceProvider ?? "");
  const voiceInfo = providerInfo(voiceProvider || provider);
  const voiceSaved = settings && (settings.voiceProvider ?? "") === voiceProvider && (voiceProvider || settings.provider === provider) ? settings : null;
  // A provider chosen for the voice starts from its first models, so taking it from OpenAI is one press.
  const voiceStart = (saved: string | null | undefined, first: string | undefined) => (voiceSaved ? (saved ?? "") : voiceProvider ? (first ?? "") : "");
  const [workProviders, setWorkProviders] = useState<Record<AiWork, AiProviderId | "">>(() => ({
    conversation: settings?.works?.conversation?.provider ?? "",
    background: settings?.works?.background?.provider ?? "",
    quick: settings?.works?.quick?.provider ?? "",
  }));
  // Which part asks for a key and which use one already there, so a provider's key is pasted once (D959).
  const sources = keySources({ provider, baseUrl: settings?.baseUrl ?? null }, [
    { slot: "search", at: endpoint(searchProvider), saved: savedAt(settings?.searchProvider, null, settings?.searchApiKeyHint) },
    { slot: "voice", at: endpoint(voiceProvider), saved: savedAt(settings?.voiceProvider, null, settings?.voiceApiKeyHint) },
    {
      slot: "image",
      at: endpoint(imageProvider, imageProvider === "custom" ? (settings?.imageBaseUrl ?? "") : null),
      saved: savedAt(settings?.imageProvider, settings?.imageBaseUrl, settings?.imageApiKeyHint),
    },
    {
      slot: "live",
      at: endpoint(liveProvider, liveProvider === "custom" ? (settings?.liveBaseUrl ?? "") : null),
      saved: savedAt(settings?.liveProvider, settings?.liveBaseUrl, settings?.liveApiKeyHint),
    },
    ...AI_WORKS.map((work) => ({
      slot: work,
      at: endpoint(workProviders[work]),
      saved: savedAt(settings?.works?.[work]?.provider, null, settings?.works?.[work]?.apiKeyHint),
    })),
  ]);
  const workNames = w.workNames as Record<AiWork, string>;
  const works = AI_WORKS.flatMap((work) => (settings?.works?.[work] ? [`${workNames[work]}: ${settings.works[work].model}`] : [])).join(" · ");
  // Round 29 (D702): on a phone each part after the provider and key is a row saying what is set; hidden fields still send.
  const p = useAdminText("settingsAi").ai.phone;
  const row = { change: p.change, done: p.done } as const;
  const off = p.off;
  const models = [settings?.embeddingModel, settings?.textModel].filter(Boolean).join(" · ");
  const voice = [settings?.transcriptionModel, settings?.speechModel].filter(Boolean).join(" · ");
  const where = [settings?.textEuOnly ?? true ? p.textEu : null, settings?.zeroDataRetention ?? true ? p.nothingKept : null].filter(Boolean).join(" · ");

  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 text-sm font-medium">
        <label htmlFor={`${id}-provider`}>{w.provider}</label>
        <select
          id={`${id}-provider`}
          name="provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value as AiProviderId)}
          className={field}
        >
          {AI_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {provider === "custom" && (
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={`${id}-base`}>{w.address}</label>
          <input
            id={`${id}-base`}
            name="baseUrl"
            type="url"
            inputMode="url"
            required
            spellCheck={false}
            defaultValue={settings?.baseUrl ?? ""}
            placeholder={"https://api.example.com/v1"}
            aria-describedby={`${id}-base-hint`}
            className={`${field} font-mono text-sm`}
          />
          <p id={`${id}-base-hint`} className="font-normal text-muted">
            {w.addressHint}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1 text-sm font-medium">
        <label htmlFor={`${id}-key`}>{keptKey ? w.newKey : w.key}</label>
        <input
          id={`${id}-key`}
          name="apiKey"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required={!keptKey}
          aria-describedby={`${id}-key-hint`}
          className={`${field} font-mono text-sm`}
        />
        <p id={`${id}-key-hint`} className="font-normal text-muted">
          {keptKey ? fillWords(w.keepKey, { hint: keptKey }) : ""}
          {fillWords(w.keyKept, { provider: info.name })}{" "}
          {info.keysUrl && (
            <a href={info.keysUrl} target="_blank" rel="noreferrer" className="underline">
              {w.whereKey}
            </a>
          )}
        </p>
      </div>

      {/* Claude writes and looks at pictures only (D958): one press takes search and the voice from OpenAI, with one key (D959). */}
      {info.onlyText && !searchProvider && !voiceProvider && (
        <div className="flex flex-col gap-2 rounded-panel border border-line p-4 text-sm">
          <p>{fillWords(w.mix, { provider: info.name })}</p>
          <button
            type="button"
            onClick={() => {
              setSearchProvider("openai");
              setVoiceProvider("openai");
            }}
            className="min-h-10 w-fit rounded-pill border border-edge px-4 font-medium hover:bg-sunken"
          >
            {w.mixButton}
          </button>
        </div>
      )}

      <PhoneRows className="max-sm:border max-sm:border-line">
      <PhoneRow title={p.models} sub={models || p.defaults} {...row}>
      <div className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <FromField
            id={`${id}-search-provider`}
            name="searchProvider"
            label={w.searchFrom}
            above={fillWords(info.onlyText ? w.noneAbove : w.providerAbove, { provider: info.name })}
            options={ROUTED}
            value={searchProvider}
            onChange={setSearchProvider}
          />
          {/* Anthropic makes no embedding model (D958): a line says what that means in place of a field that could only be left empty. */}
          {searchInfo.onlyText ? (
            <div className="flex flex-col gap-1 text-sm font-medium">
              <span>{w.embedding}</span>
              <p className="font-normal text-muted">{fillWords(w.noSearchModel, { provider: info.name })}</p>
            </div>
          ) : (
            <ModelField
              key={`embedding-${searchProvider || provider}`}
              id={`${id}-embedding`}
              name="embeddingModel"
              label={w.embedding}
              hint={w.embeddingHint}
              suggestions={searchInfo.embeddingModels}
              defaultValue={searchSaved ? (searchSaved.embeddingModel ?? "") : (searchInfo.embeddingModels[0] ?? "")}
            />
          )}
          <PartKey id={`${id}-search-key`} name="searchApiKey" source={sources.search} info={searchInfo} />
        </div>
        <ModelField
          key={`text-${provider}`}
          id={`${id}-text`}
          name="textModel"
          label={w.text}
          hint={w.textHint}
          suggestions={info.textModels}
          defaultValue={saved ? (saved.textModel ?? "") : (info.textModels[0] ?? "")}
        />
      </div>

      <VisionField
        key={`vision-${provider}`}
        id={`${id}-vision`}
        textId={`${id}-text`}
        suggestions={info.visionModels}
        defaultValue={saved ? (saved.visionModel ?? "") : ""}
        check={checkVision ?? null}
      />
      </div>
      </PhoneRow>

      <PhoneRow title={p.voice} sub={voice || p.voiceOff} {...row}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{w.voice}</legend>
        <p className="text-sm text-muted">{voiceInfo.onlyText ? fillWords(w.noVoice, { provider: info.name }) : w.voiceText}</p>
        <FromField
          id={`${id}-voice-provider`}
          name="voiceProvider"
          label={w.voiceFrom}
          above={fillWords(info.onlyText ? w.noneAbove : w.providerAbove, { provider: info.name })}
          options={ROUTED}
          value={voiceProvider}
          onChange={setVoiceProvider}
        />
        <div hidden={voiceInfo.onlyText} className="grid gap-5 sm:grid-cols-3">
          <ModelField
            key={`transcription-${voiceProvider || provider}`}
            id={`${id}-transcription`}
            name="transcriptionModel"
            label={w.transcription}
            hint={w.transcriptionHint}
            suggestions={voiceInfo.transcriptionModels}
            defaultValue={voiceStart(voiceSaved?.transcriptionModel, voiceInfo.transcriptionModels[0])}
          />
          <ModelField
            key={`speech-${voiceProvider || provider}`}
            id={`${id}-speech`}
            name="speechModel"
            label={w.speech}
            hint={w.speechHint}
            suggestions={voiceInfo.speechModels}
            defaultValue={voiceStart(voiceSaved?.speechModel, voiceInfo.speechModels[0])}
          />
          <ModelField
            key={`voice-${voiceProvider || provider}`}
            id={`${id}-voice`}
            name="speechVoice"
            label={w.speechVoice}
            hint={w.speechVoiceHint}
            suggestions={voiceInfo.voices}
            defaultValue={voiceStart(voiceSaved?.speechVoice, voiceInfo.voices[0])}
          />
        </div>
        <PartKey id={`${id}-voice-key`} name="voiceApiKey" source={sources.voice} info={voiceInfo} />
      </fieldset>

      </PhoneRow>

      <PhoneRow title={w.pictures} sub={settings?.imageModel || off} {...row}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{w.pictures}</legend>
        <p className="text-sm text-muted">{w.picturesText}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor={`${id}-image-provider`}>{w.picturesFrom}</label>
            <select
              id={`${id}-image-provider`}
              name="imageProvider"
              value={imageProvider}
              onChange={(e) => setImageProvider(e.target.value as AiProviderId | "")}
              className={field}
            >
              <option value="">{above}</option>
              {ELSEWHERE.map((p) => (
                <option key={p.id} value={p.id}>
                  {fillWords(w.ownKey, { provider: p.name })}
                </option>
              ))}
            </select>
          </div>
          <ModelField
            key={`image-${imageProvider || provider}`}
            id={`${id}-image`}
            name="imageModel"
            label={w.pictureModel}
            hint={w.newestFirst}
            suggestions={imageInfo.imageModels}
            defaultValue={settings && (settings.imageProvider ?? "") === imageProvider ? (settings.imageModel ?? "") : ""}
          />
          <ModelField
            key={`image-edit-${imageProvider || provider}`}
            id={`${id}-image-edit`}
            name="imageEditModel"
            label={w.pictureEditModel}
            hint={w.pictureEditModelHint}
            suggestions={imageInfo.imageModels}
            defaultValue={settings && (settings.imageProvider ?? "") === imageProvider ? (settings.imageEditModel ?? "") : ""}
          />
        </div>
        {imageProvider === "custom" && (
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor={`${id}-image-base`}>{w.picturesAddress}</label>
            <input
              id={`${id}-image-base`}
              name="imageBaseUrl"
              type="url"
              inputMode="url"
              required
              spellCheck={false}
              defaultValue={settings?.imageBaseUrl ?? ""}
              placeholder={"https://api.example.com/v1"}
              className={`${field} font-mono text-sm`}
            />
            <p className="font-normal text-muted">{w.picturesAddressHint}</p>
          </div>
        )}
        <PartKey id={`${id}-image-key`} name="imageApiKey" source={sources.image} info={imageInfo} />
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={`${id}-image-quality`}>{w.quality}</label>
          <select id={`${id}-image-quality`} name="imageQuality" defaultValue={settings?.imageQuality ?? ""} className={`${field} w-fit`}>
            <option value="">{w.qualityNone}</option>
            {(Object.keys(IMAGE_QUALITIES) as ImageQuality[]).map((quality) => (
              <option key={quality} value={quality}>
                {w.qualities[quality]}
              </option>
            ))}
          </select>
          <p className="font-normal text-muted">{w.qualityHint}</p>
        </div>
      </fieldset>

      </PhoneRow>

      <PhoneRow title={w.live} sub={settings?.liveModel || off} {...row}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{w.live}</legend>
        <p className="text-sm text-muted">{w.liveText}</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor={`${id}-live-provider`}>{w.liveFrom}</label>
            <select
              id={`${id}-live-provider`}
              name="liveProvider"
              value={liveProvider}
              onChange={(e) => setLiveProvider(e.target.value as AiProviderId | "")}
              className={field}
            >
              <option value="">{above}</option>
              {ELSEWHERE.map((p) => (
                <option key={p.id} value={p.id}>
                  {fillWords(w.ownKey, { provider: p.name })}
                </option>
              ))}
            </select>
          </div>
          <ModelField
            key={`live-${liveProvider || provider}`}
            id={`${id}-live`}
            name="liveModel"
            label={w.liveModel}
            hint={w.newestFirst}
            suggestions={liveInfo.liveModels}
            defaultValue={liveSaved ? (settings.liveModel ?? "") : ""}
          />
          <ModelField
            key={`live-voice-${liveProvider || provider}`}
            id={`${id}-live-voice`}
            name="liveVoice"
            label={w.liveVoice}
            hint={w.liveVoiceHint}
            suggestions={liveInfo.liveVoices}
            defaultValue={liveSaved ? (settings.liveVoice ?? "") : ""}
          />
        </div>
        {liveProvider === "custom" && (
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor={`${id}-live-base`}>{w.liveAddress}</label>
            <input
              id={`${id}-live-base`}
              name="liveBaseUrl"
              type="url"
              inputMode="url"
              required
              spellCheck={false}
              defaultValue={settings?.liveBaseUrl ?? ""}
              placeholder={"https://api.example.com/v1"}
              className={`${field} font-mono text-sm`}
            />
            <p className="font-normal text-muted">{w.liveAddressHint}</p>
          </div>
        )}
        <PartKey id={`${id}-live-key`} name="liveApiKey" source={sources.live} info={liveInfo} />
      </fieldset>

      </PhoneRow>

      <PhoneRow title={p.works} sub={works || p.worksSame} {...row}>
      {/* Lisa's depth (D959): folded until a type of work has a model of its own, so Homer's form stays one text model. */}
      <details open={Boolean(works)} className="flex flex-col gap-3">
        <summary className="w-fit cursor-pointer text-sm font-medium">{w.works}</summary>
        <div className="mt-3 flex flex-col gap-5">
          <p className="text-sm text-muted">{w.worksText}</p>
          {AI_WORKS.map((work) => {
            const from = workProviders[work];
            const workInfo = providerInfo(from || provider);
            const savedWork = settings?.works?.[work];
            const sameSaved = savedWork && (savedWork.provider ?? "") === from ? savedWork : null;
            return (
              <fieldset key={work} className="flex flex-col gap-3 rounded-panel border border-line p-4">
                <legend className="px-1 text-sm font-medium">{workNames[work]}</legend>
                <p className="text-sm text-muted">{(w.workHints as Record<AiWork, string>)[work]}</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FromField
                    id={`${id}-${work}-provider`}
                    name={`${work}Provider`}
                    label={w.workFrom}
                    above={fillWords(w.providerAbove, { provider: info.name })}
                    options={TEXT_FROM}
                    plain
                    value={from}
                    onChange={(next) => setWorkProviders((now) => ({ ...now, [work]: next }))}
                  />
                  <ModelField
                    key={`${work}-${from || provider}`}
                    id={`${id}-${work}-model`}
                    name={`${work}Model`}
                    label={w.workModel}
                    hint={w.workModelHint}
                    placeholder={from ? undefined : w.textAbove}
                    suggestions={workInfo.textModels}
                    defaultValue={sameSaved ? sameSaved.model : from ? (workInfo.textModels[0] ?? "") : ""}
                  />
                </div>
                <PartKey id={`${id}-${work}-key`} name={`${work}ApiKey`} source={sources[work]} info={workInfo} />
              </fieldset>
            );
          })}
        </div>
      </details>
      </PhoneRow>

      <PhoneRow title={p.where} sub={where || p.anywhere} {...row}>
      <div className="flex flex-col gap-5">
      {/* Hidden rather than left out for other providers, so switching back keeps them. */}
      <fieldset hidden={!info.gateway} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{w.where}</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="embeddingEuOnly" defaultChecked={settings?.embeddingEuOnly ?? false} className="mt-0.5 size-4" />
          <span>
            {w.embeddingEu}
            <span className="block text-xs text-muted">{w.embeddingEuHint}</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="textEuOnly" defaultChecked={settings?.textEuOnly ?? true} className="mt-0.5 size-4" />
          <span>
            {w.textEu}
            <span className="block text-xs text-muted">{w.textEuHint}</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="zeroDataRetention" defaultChecked={settings?.zeroDataRetention ?? true} className="mt-0.5 size-4" />
          <span>
            {w.zdr}
            <span className="block text-xs text-muted">{w.zdrHint}</span>
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {w.fallback}
          <input name="fallbackModels" defaultValue={(settings?.fallbackModels ?? []).join(", ")} placeholder={w.fallbackExample} className={field} />
          <span className="text-xs font-normal text-muted">{w.fallbackHint}</span>
        </label>
      </fieldset>

      <div className="flex flex-col gap-1 text-sm font-medium">
        <label htmlFor={`${id}-similarity`}>{w.similarity}</label>
        <input
          id={`${id}-similarity`}
          name="minSimilarity"
          type="number"
          inputMode="decimal"
          min={0}
          max={1}
          step={0.01}
          required
          defaultValue={settings?.minSimilarity ?? DEFAULT_MIN_SIMILARITY}
          aria-describedby={`${id}-similarity-hint`}
          className={`${field} w-32`}
        />
        <p id={`${id}-similarity-hint`} className="font-normal text-muted">
          {w.similarityHint}
        </p>
      </div>
      </div>
      </PhoneRow>
      </PhoneRows>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={settings?.enabled ?? true} className="size-4" />
        {w.on}
      </label>

      <div>
        <SubmitButton>{submitLabel ?? save}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Where a part comes from (D959): the main provider (`above`) or another, each named with its own key unless `plain`. */
function FromField({
  id,
  name,
  label,
  above,
  options,
  plain,
  value,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  above: string;
  options: AiProviderInfo[];
  plain?: boolean;
  value: AiProviderId | "";
  onChange: (next: AiProviderId | "") => void;
}) {
  const w = useAdminText("settingsAi").ai.form;
  return (
    <div className="flex flex-col gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <Select id={id} name={name} value={value} onChange={(e) => onChange(e.target.value as AiProviderId | "")}>
        <option value="">{above}</option>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {plain ? p.name : fillWords(w.ownKey, { provider: p.name })}
          </option>
        ))}
      </Select>
    </div>
  );
}

/**
 * A part's key (D959), as `keySources()` says where it comes from: nothing where the part uses the main provider; a line where it uses
 * the key above or one saved or pasted for its provider elsewhere, with another key one press away; else a field, its saved key kept
 * while left empty.
 */
function PartKey({ id, name, source, info }: { id: string; name: string; source: KeySource | undefined; info: AiProviderInfo }) {
  const w = useAdminText("settingsAi").ai.form;
  if (!source || source.kind === "none") return null;
  if (source.kind === "main") return <p className="text-sm text-muted">{w.keyMain}</p>;
  const input = (required: boolean) => (
    <input id={id} name={name} type="password" autoComplete="off" spellCheck={false} required={required} className={`${field} font-mono text-sm`} />
  );
  if (source.kind === "shared" || source.kind === "above") {
    return (
      <div className="flex flex-col gap-1 text-sm">
        <p className="text-muted">
          {source.kind === "shared" ? fillWords(w.keyShared, { provider: info.name, hint: source.hint }) : fillWords(w.keyAbove, { provider: info.name })}
        </p>
        <details>
          <summary className="w-fit cursor-pointer font-medium underline">{w.anotherKey}</summary>
          <div className="mt-2 flex flex-col gap-1 font-medium">
            <label htmlFor={id}>{fillWords(w.keyFor, { provider: info.name })}</label>
            {input(false)}
          </div>
        </details>
      </div>
    );
  }
  const kept = source.kind === "kept" ? source.hint : null;
  return (
    <div className="flex flex-col gap-1 text-sm font-medium">
      <label htmlFor={id}>{fillWords(kept ? w.newKeyFor : w.keyFor, { provider: info.name })}</label>
      {input(!kept)}
      <p className="font-normal text-muted">
        {kept ? fillWords(w.keepKey, { hint: kept }) : ""}
        {fillWords(w.keptFor, { provider: info.name })}{" "}
        {!kept && info.keysUrl && (
          <a href={info.keysUrl} target="_blank" rel="noreferrer" className="underline">
            {w.whereKey}
          </a>
        )}
      </p>
    </div>
  );
}

function ModelField({
  id,
  name,
  label,
  hint,
  suggestions,
  defaultValue,
  placeholder,
}: {
  id: string;
  name: string;
  label: string;
  hint: string;
  suggestions: string[];
  defaultValue: string;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        list={suggestions.length > 0 ? `${id}-list` : undefined}
        autoComplete="off"
        spellCheck={false}
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-describedby={`${id}-hint`}
        className={`${field} font-mono text-sm`}
      />
      {suggestions.length > 0 && (
        <datalist id={`${id}-list`}>
          {suggestions.map((model) => (
            <option key={model} value={model} />
          ))}
        </datalist>
      )}
      <p id={`${id}-hint`} className="font-normal text-muted">
        {hint}
      </p>
    </div>
  );
}

export type AiVisionCheckResult = VisionCheck;

/**
 * The model that looks at pictures (D163): copying a page and writing alt texts send it pictures. Suggestions are one press each; any name
 * can be typed; and "Check that it sees pictures" sends the model a small picture of two coloured bands and asks which colours they are,
 * so a model that cannot see (or only guesses) is found out before anything relies on it. Empty uses the text model.
 */
function VisionField({
  id,
  textId,
  suggestions,
  defaultValue,
  check,
}: {
  id: string;
  textId: string;
  suggestions: { model: string; note: string }[];
  defaultValue: string;
  check: ((model: string) => Promise<AiVisionCheckResult>) | null;
}) {
  const w = useAdminText("settingsAi").ai.form;
  const [value, setValue] = useState(defaultValue);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AiVisionCheckResult | null>(null);
  const change = (next: string) => {
    setValue(next);
    setResult(null);
  };
  // Empty checks the text model, which is what would be used.
  const checked = () => value.trim() || (document.getElementById(textId) as HTMLInputElement | null)?.value.trim() || "";
  return (
    <div id="vision" className="flex scroll-mt-20 flex-col gap-2 rounded-panel border border-line p-4 text-sm">
      <label htmlFor={id} className="font-medium">
        {w.vision}
      </label>
      <p className="text-muted">{w.visionText}</p>
      <input
        id={id}
        name="visionModel"
        value={value}
        onChange={(e) => change(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        placeholder={w.visionPlaceholder}
        className={`${field} font-mono text-sm`}
      />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={w.visionSuggestions}>
          {suggestions.map((s) => (
            <button
              key={s.model}
              type="button"
              aria-pressed={value === s.model}
              onClick={() => change(s.model)}
              className={`min-h-9 rounded-pill border px-3 text-left ${value === s.model ? "border-brand bg-sunken" : "border-edge hover:bg-sunken"}`}
            >
              <span className="font-mono text-xs">{s.model}</span>
              <span className="ml-2 text-muted">{s.note}</span>
            </button>
          ))}
        </div>
      )}
      {check && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setResult(await check(checked())))}
            className="min-h-10 w-fit rounded-pill border border-edge px-4 font-medium hover:bg-sunken disabled:opacity-50"
          >
            {pending ? w.looking : w.checkVision}
          </button>
          <p className="text-muted">{w.checkVisionHint}</p>
          <p role="status" className={result && !result.ok ? "text-danger-text" : ""}>
            {result?.ok && fillWords(w.sees, { model: result.model, s: (result.ms / 1000).toFixed(1) })}
            {result && !result.ok && `✗ ${result.message}`}
          </p>
        </div>
      )}
    </div>
  );
}

export type AiTestResult =
  | { embedding: { ok: boolean; message: string } | null; text: { ok: boolean; message: string } | null; works?: { ok: boolean; message: string }[] }
  | { error: string };

/** Tries the saved models now and says how each went. */
export function AiTestButton({ action }: { action: () => Promise<AiTestResult> }) {
  const w = useAdminText("settingsAi").ai.form;
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AiTestResult | null>(null);
  const lines =
    result && "error" in result
      ? [{ ok: false, message: result.error }]
      : result
        ? [result.embedding, result.text, ...(result.works ?? [])].filter((part): part is { ok: boolean; message: string } => part !== null)
        : [];
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setResult(await action()))}
        className="min-h-10 w-fit rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken disabled:opacity-50"
      >
        {pending ? w.testing : w.test}
      </button>
      <ul role="status" className="flex flex-col gap-1 text-sm">
        {lines.map((line) => (
          <li key={line.message} className={line.ok ? "" : "text-danger-text"}>
            {line.ok ? "✓ " : "✗ "}
            {line.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export type AiEvalResult =
  | { model: string; passed: number; total: number; ok: boolean; ms: number; failures: { query: string; problems: string[]; answer?: string }[] }
  | { error: string };

/** Runs the query-understanding eval against the saved text model and shows how it did (D75). */
export function AiEvalButton({ action }: { action: () => Promise<AiEvalResult> }) {
  const w = useAdminText("settingsAi").ai.form;
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AiEvalResult | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setResult(await action()))}
        className="min-h-10 w-fit rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken disabled:opacity-50"
      >
        {pending ? w.checking : w.checkUnderstanding}
      </button>
      <div role="status" className="text-sm">
        {result && "error" in result && <p className="text-danger-text">✗ {result.error}</p>}
        {result && !("error" in result) && (
          <>
            <p className={result.ok ? "" : "text-danger-text"}>
              {result.ok ? w.passes : w.fails}
              {fillWords(w.understood, {
                model: result.model,
                passed: result.passed,
                total: result.total,
                share: Math.round((result.passed / result.total) * 100),
                s: (result.ms / 1000).toFixed(1),
              })}
            </p>
            {result.failures.length > 0 && (
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
                {result.failures.map((failure) => (
                  <li key={failure.query}>
                    <span className="font-medium">“{failure.query}”</span>: {failure.problems.join("; ")}
                    {failure.answer && (
                      <code className="mt-0.5 block break-all text-xs text-muted">{fillWords(w.answered, { answer: failure.answer })}</code>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export type AiImageTestResult = { ok: true; dataUrl: string; ms: number } | { ok: false; message: string };

/** Makes one small test picture with the saved picture model and shows it (not kept). */
export function AiImageTestButton({ action }: { action: () => Promise<AiImageTestResult> }) {
  const w = useAdminText("settingsAi").ai.form;
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AiImageTestResult | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setResult(await action()))}
        className="min-h-10 w-fit rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken disabled:opacity-50"
      >
        {pending ? w.making : w.testPicture}
      </button>
      <div role="status" className="text-sm">
        {result && !result.ok && <p className="text-danger-text">✗ {result.message}</p>}
        {result?.ok && (
          <div className="flex flex-col gap-2">
            <p>{fillWords(w.made, { s: (result.ms / 1000).toFixed(1) })}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small test picture, never kept */}
            <img src={result.dataUrl} alt={w.testAlt} width={256} height={256} className="rounded-md border border-line" />
          </div>
        )}
      </div>
    </div>
  );
}
