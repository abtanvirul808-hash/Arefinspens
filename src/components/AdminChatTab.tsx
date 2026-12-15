import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  MessageSquare,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  ChannelIconStyle,
  ChatWidgetConfig,
  FloatingChatIconStyle,
  MessagingChannel,
  MessagingPlatform,
} from '../types';
import {
  buildChannelChatUrl,
  buildWhatsAppChatUrl,
  CHAT_COLOR_PRESETS,
  CHAT_SIZE_PRESETS,
  DEFAULT_CHAT_WIDGET_CONFIG,
  isLightHexColor,
  isLiquidGlassColor,
  MAX_CHAT_BUTTON_SIZE,
  MESSAGING_PLATFORM_META,
  MIN_CHAT_BUTTON_SIZE,
  normalizeChatButtonSize,
  normalizeChatColor,
  normalizeHexColor,
  sanitizeChatWidgetConfig,
  sanitizeSafeImageSrc,
  VALID_CHANNEL_ICON_STYLES,
  VALID_ICON_STYLES,
} from '../utils/chatWidget';
import { ChannelBadgeIcon, ChatWidgetIcon } from './FloatingChatButton';

const ICON_STYLE_LABELS: Record<FloatingChatIconStyle, string> = {
  'whatsapp-classic': 'WhatsApp Classic',
  'whatsapp-bubble': 'WhatsApp Bubble',
  'chat-spark': 'Chat Bubble',
  headset: 'Support Headset',
  send: 'Paper Plane',
  'custom-image': 'Custom Image',
};

const CHANNEL_ICON_LABELS: Record<ChannelIconStyle, string> = {
  platform: 'Platform Default',
  'whatsapp-classic': 'WhatsApp Classic',
  'whatsapp-bubble': 'WhatsApp Bubble',
  'chat-spark': 'Chat Bubble',
  headset: 'Support Headset',
  send: 'Paper Plane',
  phone: 'Phone Call',
  'custom-image': 'Custom Image',
};

const PLATFORM_LIST = Object.keys(MESSAGING_PLATFORM_META) as MessagingPlatform[];

export const AdminChatTab: React.FC = () => {
  const { chatWidgetConfig, updateChatWidgetConfig, showToast } = useStore();
  const [draft, setDraft] = useState<ChatWidgetConfig>(() =>
    sanitizeChatWidgetConfig(chatWidgetConfig)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [newPlatform, setNewPlatform] = useState<MessagingPlatform>('messenger');

  const previewUrl = useMemo(() => buildWhatsAppChatUrl(draft), [draft]);
  const isGlassButton = isLiquidGlassColor(draft.buttonColor);
  const buttonSize = normalizeChatButtonSize(draft.buttonSize, 56);
  const normalizedButtonHex = normalizeHexColor(draft.buttonColor, '#25D366');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const cleaned = sanitizeChatWidgetConfig(draft);
      setDraft(cleaned);
      const res = await updateChatWidgetConfig(cleaned);
      if (!res.ok) {
        showToast(res.error || 'Could not update chat widget settings');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(sanitizeChatWidgetConfig(DEFAULT_CHAT_WIDGET_CONFIG));
    showToast('Draft reset to defaults — click Save Changes to apply');
  };

  const handleAddChannel = () => {
    if (draft.channels.length >= 10) {
      showToast('Maximum 10 extra messaging channels supported');
      return;
    }
    const meta = MESSAGING_PLATFORM_META[newPlatform];
    const nextChannel: MessagingChannel = {
      id: `${newPlatform}-${Date.now().toString(36)}`,
      platform: newPlatform,
      label: meta.defaultLabel,
      handle: '',
      url: '',
      prefillMessage: '',
      iconStyle: 'platform',
      customIconUrl: '',
      color: meta.color,
      enabled: true,
    };
    setDraft((prev) => ({
      ...prev,
      channels: [...prev.channels, nextChannel],
    }));
  };

  const updateChannel = (id: string, patch: Partial<MessagingChannel>) => {
    setDraft((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch)),
    }));
  };

  const removeChannel = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      channels: prev.channels.filter((ch) => ch.id !== id),
    }));
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Top Status & Enable Switch */}
      <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]/45 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-accent dark:text-accent-bright" />
            <h3 className="text-sm font-bold text-[var(--text-main)]">
              Floating Storefront Chat Widget
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Configure WhatsApp and extra support channels shown in the bottom-right corner.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {draft.enabled ? 'Visible on Store' : 'Hidden'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={draft.enabled}
            onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
              draft.enabled ? 'bg-accent' : 'bg-zinc-600/50'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full transition-transform ${
                draft.enabled
                  ? 'translate-x-5 bg-[var(--accent-cta-text)]'
                  : 'translate-x-0 bg-white'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Primary WhatsApp & Appearance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Primary WhatsApp Settings */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Primary WhatsApp & Launcher Text
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Launcher Tooltip Label
              </span>
              <input
                type="text"
                value={draft.buttonLabel || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, buttonLabel: e.target.value }))}
                placeholder="Chat with us"
                maxLength={60}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                WhatsApp Menu Title
              </span>
              <input
                type="text"
                value={draft.whatsappLabel || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, whatsappLabel: e.target.value }))}
                placeholder="WhatsApp"
                maxLength={60}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                WhatsApp Number
              </span>
              <input
                type="text"
                value={draft.whatsappNumber}
                onChange={(e) => setDraft((prev) => ({ ...prev, whatsappNumber: e.target.value }))}
                placeholder="+8801886338818"
                maxLength={30}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] font-mono-num focus:outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Custom WhatsApp URL (Optional)
              </span>
              <input
                type="url"
                value={draft.whatsappLink || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, whatsappLink: e.target.value }))}
                placeholder="https://wa.me/8801..."
                maxLength={400}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Default Prefill Message
            </span>
            <textarea
              rows={2}
              value={draft.prefillMessage}
              onChange={(e) => setDraft((prev) => ({ ...prev, prefillMessage: e.target.value }))}
              placeholder="Assalamu Alaikum! I would like to ask about a pen from Arefin Mart."
              maxLength={300}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent resize-none"
            />
          </label>

          {previewUrl && (
            <div className="pt-1 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="truncate">Active link: {previewUrl}</span>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent dark:text-accent-bright font-semibold shrink-0 hover:underline"
              >
                Test <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>

        {/* Right: Visual Style & Live Preview */}
        <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Button Appearance & Preview
            </h4>
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                {buttonSize}px
              </span>
              <div
                className={`rounded-full flex items-center justify-center shrink-0 overflow-hidden ${
                  isGlassButton ? 'liquid-glass-circle' : ''
                }`}
                style={
                  isGlassButton
                    ? { width: 42, height: 42 }
                    : {
                        width: 42,
                        height: 42,
                        backgroundColor: normalizedButtonHex,
                        color: isLightHexColor(normalizedButtonHex) ? '#111827' : '#ffffff',
                      }
                }
              >
                <ChatWidgetIcon
                  iconStyle={draft.iconStyle}
                  customIconUrl={draft.customIconUrl}
                  sizeClass="w-5 h-5"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Icon Style
              </span>
              <select
                value={draft.iconStyle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    iconStyle: e.target.value as FloatingChatIconStyle,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
              >
                {VALID_ICON_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {ICON_STYLE_LABELS[style]}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)] block">
                Button Size ({buttonSize}px)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={MIN_CHAT_BUTTON_SIZE}
                  max={MAX_CHAT_BUTTON_SIZE}
                  value={buttonSize}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      buttonSize: normalizeChatButtonSize(e.target.value),
                    }))
                  }
                  className="flex-1 accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {CHAT_SIZE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, buttonSize: preset.size }))}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                      buttonSize === preset.size
                        ? 'border-accent bg-accent/15 text-accent dark:text-accent-bright'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {draft.iconStyle === 'custom-image' && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Custom Icon Image URL
              </span>
              <input
                type="url"
                value={draft.customIconUrl || ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, customIconUrl: e.target.value }))
                }
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-accent"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)] block">
              Button Color
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {CHAT_COLOR_PRESETS.map((preset) => {
                const selected =
                  normalizeChatColor(draft.buttonColor).toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, buttonColor: preset.hex }))}
                    title={preset.label}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                      selected
                        ? 'border-[var(--text-main)] scale-110'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && (
                      <Check
                        className={`w-3.5 h-3.5 ${
                          isLightHexColor(preset.hex) ? 'text-zinc-900' : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, buttonColor: 'liquid-glass' }))}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  isGlassButton
                    ? 'border-accent bg-accent/15 text-accent dark:text-accent-bright'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                Liquid Glass
              </button>

              <input
                type="color"
                aria-label="Custom button color"
                value={normalizedButtonHex}
                onChange={(e) => setDraft((prev) => ({ ...prev, buttonColor: e.target.value }))}
                className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-[var(--border-subtle)]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Extra Channels */}
      <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[var(--text-main)]">
              Additional Messaging Channels ({draft.channels.length}/10)
            </h4>
            <p className="text-xs text-[var(--text-muted)]">
              Messenger, Telegram, Instagram, Phone Call, or custom support links.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={newPlatform}
              onChange={(e) => setNewPlatform(e.target.value as MessagingPlatform)}
              className="px-2.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:border-accent"
            >
              {PLATFORM_LIST.map((p) => (
                <option key={p} value={p}>
                  {MESSAGING_PLATFORM_META[p].defaultLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddChannel}
              disabled={draft.channels.length >= 10}
              className="px-3 py-2 rounded-lg text-xs font-semibold border border-accent/45 bg-accent/15 text-accent dark:text-accent-bright hover:bg-accent/25 disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Channel
            </button>
          </div>
        </div>

        {draft.channels.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border-subtle)] rounded-lg">
            No extra channels added yet. Customers will see your primary WhatsApp option.
          </p>
        ) : (
          <div className="space-y-3">
            {draft.channels.map((ch) => {
              const meta = MESSAGING_PLATFORM_META[ch.platform] || MESSAGING_PLATFORM_META.custom;
              const resolvedUrl = buildChannelChatUrl(ch, draft.prefillMessage);
              const chColor = normalizeChatColor(ch.color, meta.color);
              const chGlass = isLiquidGlassColor(chColor);
              const chHex = normalizeHexColor(chColor, meta.color);
              const hasCustomImg =
                ch.iconStyle === 'custom-image' && Boolean(sanitizeSafeImageSrc(ch.customIconUrl));

              return (
                <div
                  key={ch.id}
                  className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]/35 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 overflow-hidden ${
                          chGlass ? 'liquid-glass-circle' : ''
                        }`}
                        style={
                          hasCustomImg
                            ? { backgroundColor: '#ffffff' }
                            : chGlass
                            ? undefined
                            : {
                                backgroundColor: chHex,
                                color: isLightHexColor(chHex) ? '#111827' : '#ffffff',
                              }
                        }
                      >
                        <ChannelBadgeIcon
                          platform={ch.platform}
                          iconStyle={ch.iconStyle || 'platform'}
                          customIconUrl={ch.customIconUrl}
                          sizeClass="w-4 h-4"
                        />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[var(--text-main)]">
                          {ch.label || meta.defaultLabel}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {meta.defaultLabel}
                          {resolvedUrl ? ' • Link ready' : ' • Enter handle or URL'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateChannel(ch.id, { enabled: !ch.enabled })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          ch.enabled
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {ch.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeChannel(ch.id)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        aria-label={`Remove ${ch.label}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Display Label
                      </span>
                      <input
                        type="text"
                        value={ch.label}
                        onChange={(e) => updateChannel(ch.id, { label: e.target.value })}
                        placeholder={meta.defaultLabel}
                        maxLength={60}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {meta.handleLabel}
                      </span>
                      <input
                        type="text"
                        value={ch.handle}
                        onChange={(e) => updateChannel(ch.id, { handle: e.target.value })}
                        placeholder={meta.handlePlaceholder}
                        maxLength={180}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Direct URL (Optional Override)
                      </span>
                      <input
                        type="url"
                        value={ch.url}
                        onChange={(e) => updateChannel(ch.id, { url: e.target.value })}
                        placeholder={meta.linkPlaceholder}
                        maxLength={400}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Icon Style
                      </span>
                      <select
                        value={ch.iconStyle || 'platform'}
                        onChange={(e) =>
                          updateChannel(ch.id, {
                            iconStyle: e.target.value as ChannelIconStyle,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      >
                        {VALID_CHANNEL_ICON_STYLES.map((st) => (
                          <option key={st} value={st}>
                            {CHANNEL_ICON_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Channel Prefill (Optional)
                      </span>
                      <input
                        type="text"
                        value={ch.prefillMessage || ''}
                        onChange={(e) => updateChannel(ch.id, { prefillMessage: e.target.value })}
                        placeholder="Optional message override"
                        maxLength={300}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-accent"
                      />
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={chHex}
                        onChange={(e) => updateChannel(ch.id, { color: e.target.value })}
                        aria-label={`Color for ${ch.label}`}
                        className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border border-[var(--border-subtle)] shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateChannel(ch.id, {
                            color: chGlass ? meta.color : 'liquid-glass',
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          chGlass
                            ? 'border-accent bg-accent/15 text-accent dark:text-accent-bright'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {chGlass ? 'Glass On' : 'Use Glass'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={handleResetDefaults}
          className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Draft
        </button>

        <button
          type="submit"
          disabled={isSaving}
          className="px-5 py-2.5 rounded-xl text-xs font-bold text-[var(--accent-cta-text)] cta-glow-red disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
        >
          {isSaving ? 'Saving...' : 'Save Support Chat Settings'}
        </button>
      </div>
    </form>
  );
};
