<!--
  The feedback form itself: a message, then an optional name and reply address, and Send, with the link to the view
  on screen. Its owner keeps the draft, so a panel closed and opened again still holds what was
  typed. A message that is only spaces, or an address the relay would refuse, is said at its field
  and nothing is sent (COLO-09). A send that fails says why (COLO-11), keeps the message and offers
  the address, which is itself the copy button. A sent message gives focus to the thanks that
  replaces the form (COLO-12).
-->
<script module lang="ts">
  import { getContext, untrack } from 'svelte';
  import { CONTACT_ADDRESS } from '../../lib/core/methods.ts';
  import { deviceDetails } from './device-details.ts';
  import { FeedbackError, MAX_EMAIL, isEmail, sendFeedback } from './feedback.ts';

  export class FeedbackDraft {
    name = $state('');
    email = $state('');
    message = $state('');
    /** The device details shown and sent with the message; null until the reader ticks the box. */
    device = $state<string | null>(null);
    status = $state<'idle' | 'sending' | 'sent' | 'edited-after-send'>('idle');
    /** Why the last send failed, until the next one. */
    failure = $state<FeedbackError | null>(null);

    /**
     * A panel opened again after a send is ready for another message; only opening resets it.
     * Ticked device details are read again, since the window may have changed since.
     */
    reopen() {
      untrack(() => {
        if (this.status === 'sent') this.status = 'idle';
        if (this.device !== null) this.device = deviceDetails();
      });
    }
  }

  /** Desktop and phone share the app's draft. An independently mounted form owns its own. */
  export function getFeedbackDraft(): FeedbackDraft {
    return getContext<FeedbackDraft | undefined>(FeedbackDraft) ?? new FeedbackDraft();
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { announce, REPEAT_GAP_MS } from '../../lib/ui/announcer.svelte.ts';
  import CopyValue from '../../lib/ui/CopyValue.svelte';
  import StatusLine from '../../lib/ui/StatusLine.svelte';

  let {
    lang,
    draft,
    modalOpen = false,
  }: { lang: Language; draft: FeedbackDraft; modalOpen?: boolean } = $props();

  const uid = $props.id();
  const copy = $derived(t(lang, 'footer'));
  const emailId = `feedback-email-${uid}`;
  const messageId = `feedback-message-${uid}`;
  const deviceId = `feedback-device-${uid}`;

  // Said at the field from Send until the entry is corrected.
  let emailInvalid = $state(false);
  let messageEmpty = $state(false);
  const invalidReplyAddress = (email: string) => email !== '' && !isEmail(email);
  let said = $state<HTMLElement | null>(null);
  let form = $state<HTMLFormElement>();
  let modalStatus = $state('');
  let repeatTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!modalOpen) modalStatus = '';
    return () => clearTimeout(repeatTimer);
  });

  function reportResult(text: string) {
    clearTimeout(repeatTimer);
    if (!form?.closest('dialog:modal')) {
      announce(text);
    } else if (modalStatus === text) {
      modalStatus = '';
      repeatTimer = setTimeout(() => (modalStatus = text), REPEAT_GAP_MS);
    } else {
      modalStatus = text;
    }
  }

  function failed(failure: FeedbackError): string {
    const words = copy.feedbackFailed;
    return failure.reason === 'rateLimited'
      ? words.rateLimited(failure.retryAfter)
      : words[failure.reason];
  }

  async function send(event: SubmitEvent) {
    event.preventDefault();
    if (draft.status === 'sending') return;
    const submitted = { name: draft.name, email: draft.email, message: draft.message };
    const email = submitted.email.trim();
    const message = submitted.message.trim();
    emailInvalid = invalidReplyAddress(email);
    messageEmpty = message === '';
    if (emailInvalid || messageEmpty) {
      await tick();
      document.getElementById(messageEmpty ? messageId : emailId)!.focus();
      return;
    }
    draft.status = 'sending';
    draft.failure = null;
    clearTimeout(repeatTimer);
    modalStatus = '';
    try {
      await sendFeedback({
        name: submitted.name.trim(),
        ...(email !== '' && { email }),
        message,
        // The Worker refuses a view over 8,000 characters, which many hidden regions pass; the
        // cut link still opens the page for the maintainer.
        view: location.href.slice(0, 8_000),
        ...(draft.device !== null && { device: draft.device }),
      });
    } catch (error) {
      draft.status = 'idle';
      if (!(error instanceof FeedbackError)) throw error;
      console.error(error);
      draft.failure = error;
      reportResult(`${failed(error)} ${CONTACT_ADDRESS}`);
      return;
    }
    if (
      draft.message !== submitted.message ||
      draft.name !== submitted.name ||
      draft.email !== submitted.email
    ) {
      draft.status = 'edited-after-send';
      reportResult(copy.feedbackDraftKept);
      return;
    }
    draft.message = '';
    draft.status = 'sent';
    await tick();
    // Focus reads the thanks; a panel closed while sending has none to focus, so it is said.
    if (said?.checkVisibility({ visibilityProperty: true })) said.focus();
    if (!said || document.activeElement !== said) announce(copy.feedbackSent);
  }
</script>

{#if modalOpen}<StatusLine class="visually-hidden" text={modalStatus} />{/if}
{#if draft.status === 'sent'}
  <p bind:this={said} class="feedback feedback-said" tabindex="-1">{copy.feedbackSent}</p>
{:else}
  <!-- Checked here, at the fields, in the reader's language, not by the browser's bubbles. -->
  <form class="feedback" novalidate onsubmit={send} bind:this={form}>
    <label for={messageId}>{copy.feedbackMessage}</label>
    <textarea
      id={messageId}
      rows="5"
      required
      maxlength="10000"
      aria-invalid={messageEmpty}
      aria-describedby={messageEmpty
        ? `feedback-message-error-${uid} feedback-message-note-${uid}`
        : `feedback-message-note-${uid}`}
      bind:value={draft.message}
      oninput={(event) => {
        if (event.currentTarget.value.trim()) messageEmpty = false;
      }}></textarea>
    {#if messageEmpty}
      <p id="feedback-message-error-{uid}" class="feedback-error">{copy.feedbackMessageEmpty}</p>
    {/if}
    <p id="feedback-message-note-{uid}" class="feedback-note">{copy.feedbackNote}</p>
    <label for="feedback-name-{uid}">{copy.feedbackName}</label>
    <!-- The Worker's limits (workers/feedback). -->
    <input
      id="feedback-name-{uid}"
      type="text"
      autocomplete="name"
      maxlength="200"
      bind:value={draft.name}
    />
    <label for={emailId}>{copy.feedbackEmail}</label>
    <input
      id={emailId}
      type="email"
      autocomplete="email"
      maxlength={MAX_EMAIL}
      aria-invalid={emailInvalid}
      aria-describedby={emailInvalid
        ? `feedback-email-error-${uid} feedback-email-note-${uid}`
        : `feedback-email-note-${uid}`}
      bind:value={draft.email}
      oninput={(event) => {
        if (emailInvalid) emailInvalid = invalidReplyAddress(event.currentTarget.value.trim());
      }}
    />
    {#if emailInvalid}
      <p id="feedback-email-error-{uid}" class="feedback-error">{copy.feedbackEmailInvalid}</p>
    {/if}
    <p id="feedback-email-note-{uid}" class="feedback-note">{copy.feedbackEmailNote}</p>
    <label class="feedback-check">
      <input
        type="checkbox"
        checked={draft.device !== null}
        aria-describedby={draft.device === null
          ? `${deviceId}-note`
          : `${deviceId}-note ${deviceId}`}
        onchange={(event) => (draft.device = event.currentTarget.checked ? deviceDetails() : null)}
      />
      <span>{copy.feedbackDevice}</span>
    </label>
    <p id="{deviceId}-note" class="feedback-note">{copy.feedbackDeviceNote}</p>
    {#if draft.device !== null}
      <!-- Exactly what is sent; English, as the maintainer reads it. -->
      <pre id={deviceId} class="feedback-device" lang="en">{draft.device}</pre>
    {/if}
    {#if draft.status === 'edited-after-send'}<p class="feedback-note">
        {copy.feedbackDraftKept}
      </p>{/if}
    {#if draft.failure}
      <!-- Said by the announcer, which says it again when the same failure repeats. -->
      <p class="feedback-failed">
        {failed(draft.failure)}
        <CopyValue
          value={CONTACT_ADDRESS}
          words={t(lang, 'inspector').copyValue}
          report={reportResult}
        />
      </p>
    {/if}
    <button
      type="submit"
      class="feedback-send"
      aria-disabled={draft.status === 'sending' || undefined}
    >
      {draft.status === 'sending' ? copy.feedbackSending : copy.feedbackSend}
    </button>
  </form>
{/if}

<style>
  @layer features {
    .feedback {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      white-space: normal;
    }
    .feedback label:not(.feedback-check) {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
    }
    /* The search field's look: navigation ground at rest, base ground and a teal edge while focused. */
    .feedback :is(input:not([type='checkbox']), textarea) {
      width: 100%;
      min-height: var(--control-height);
      margin: 0 0 var(--space-1);
      padding: var(--space-1) var(--space-2);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      background: var(--surface-navigation);
      color: var(--text-primary);
      font: inherit;
      transition: border-color var(--ui-transition) var(--ease-ui);
    }
    .feedback textarea {
      resize: vertical;
    }
    @media (max-height: 480px) and (orientation: landscape) {
      /* Keep five rows where they fit, leaving the label and validation message in view. */
      .feedback textarea {
        height: min(30dvh, calc(5lh + 2 * var(--space-1) + 2px));
      }
    }
    .feedback :is(input:not([type='checkbox']), textarea):focus {
      border-color: var(--accent);
      background: var(--surface-base);
    }
    .feedback :is(input:not([type='checkbox']), textarea)[aria-invalid='true'] {
      border-color: var(--danger);
    }
    .feedback-note,
    .feedback-error,
    .feedback-failed {
      margin: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .feedback-error {
      color: var(--danger);
    }
    /* A field's note closes its group, so the next label starts a new one. */
    .feedback-note {
      margin-bottom: var(--space-2);
    }
    .feedback-failed {
      overflow-wrap: anywhere;
    }
    .feedback .feedback-check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--row-height);
      color: var(--text-primary);
      font-size: var(--text-ui);
      cursor: pointer;
    }
    .feedback-check input {
      appearance: none;
      display: grid;
      place-content: center;
      flex: none;
      width: 16px;
      height: 16px;
      margin: 0;
      border: 1px solid var(--border-control);
      border-radius: var(--radius-small);
      background: var(--surface-base);
      cursor: pointer;
    }
    .feedback-check input::before {
      content: '';
      width: 8px;
      height: 4px;
      border-left: 1.5px solid transparent;
      border-bottom: 1.5px solid transparent;
      transform: rotate(-45deg) translateY(-1px);
    }
    .feedback-check input:checked {
      background: var(--accent);
      border-color: var(--accent);
    }
    .feedback-check input:checked::before {
      border-color: var(--surface-base);
    }
    .feedback-device {
      margin: 0 0 var(--space-2);
      padding: var(--space-2);
      border-radius: var(--radius-control);
      background: var(--surface-navigation);
      color: var(--text-secondary);
      font: var(--text-caption) / var(--lh-caption) var(--font-mono);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    @media (pointer: coarse) {
      .feedback .feedback-check {
        min-height: 44px;
      }
      .feedback-check input {
        width: 20px;
        height: 20px;
      }
      .feedback-check input::before {
        width: 11px;
        height: 6px;
      }
    }
    /* The one command, filled as the panel's primary action. */
    .feedback-send {
      justify-self: start;
      min-height: var(--control-height);
      margin-top: var(--space-1);
      padding: 0 var(--space-3);
      border: 0;
      border-radius: var(--radius-control);
      background: var(--primary-fill);
      color: var(--primary-ink);
      font-weight: 500;
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    /* A pointer press answers; a key press does not animate. */
    .feedback-send:active:not([aria-disabled], :focus-visible) {
      transform: scale(var(--press-scale));
    }
    .feedback-send[aria-disabled] {
      cursor: progress;
    }
    @media (hover: hover) and (pointer: fine) {
      .feedback-send:hover {
        background: var(--primary-fill-hover);
      }
      .feedback :is(input:not([type='checkbox']), textarea):hover:not(:focus) {
        border-color: var(--text-secondary);
      }
    }
  }

  @layer a11y {
    @media (forced-colors: active) {
      /* The tick would be forced to ink on every box, checked or not: the system control draws itself. */
      .feedback-check input {
        appearance: auto;
        background: Canvas;
        border-color: CanvasText;
      }
      .feedback-check input::before {
        content: none;
      }
    }
  }
</style>
