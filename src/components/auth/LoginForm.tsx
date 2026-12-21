"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Layout";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { FormMessage, TextField } from "@/components/ui/Field";
import { Checkbox } from "@/components/ui/Extras";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import {
  type LoginState,
  type PasswordState,
  resendSignupLink,
  type SignupFields,
  signInWithEmail,
  signInWithPassword,
  signInWithProvider,
  signUpWithPassword,
} from "@/server/actions/auth";

const t = fr.login;

export type AuthMode = "login" | "signup";

const modes: { value: AuthMode; label: string }[] = [
  { value: "login", label: t.modeLogin },
  { value: "signup", label: t.modeSignup },
];

const submitLabel = (label: string) => (
  <>
    {label}
    <Icon name="arrowRight" className="size-5" />
  </>
);

/** Connexion et inscription : onglets Connexion / Inscription, mot de passe, puis lien magique et Google. */
export function LoginForm({
  next,
  initialError,
  initialMode = "login",
}: {
  next: string;
  initialError?: string;
  initialMode?: AuthMode;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);

  return (
    <div className="flex flex-col gap-6">
      <Segmented block label={t.modesLabel} options={modes} value={mode} onChange={setMode} />
      {mode === "login" ? <PasswordLogin next={next} initialError={initialError} /> : <Signup next={next} />}
      <Alternatives next={next} mode={mode} />
    </div>
  );
}

/** Réponse du serveur : prend le focus à chaque nouvelle réponse, ce qui l'amène aussi à l'écran. */
function Answer({ state, children }: { state: PasswordState; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [state]);
  return (
    <div ref={ref} tabIndex={-1} className="scroll-mt-24">
      {children}
    </div>
  );
}

function PasswordLogin({ next, initialError }: { next: string; initialError?: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(signInWithPassword, { status: "idle" });
  const error =
    state.status === "error"
      ? { title: state.title, message: state.message }
      : state.status === "idle" && initialError
        ? { title: undefined, message: initialError }
        : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="t-2">{t.welcomeBack}</h2>
        <p className="t-small muted">{t.welcomeBackLead}</p>
      </div>
      {error && (
        <Answer state={state}>
          <Callout tone="error" title={error.title}>
            {error.message}
          </Callout>
        </Answer>
      )}
      <form action={action} className="flex flex-col gap-5">
        <input type="hidden" name="next" value={next} />
        <TextField
          id="login-email"
          name="email"
          type="email"
          label={t.email}
          placeholder={t.emailPlaceholder}
          autoComplete="email"
          inputMode="email"
          defaultValue={state.status === "error" ? state.fields?.email : undefined}
          required
        />
        <TextField
          id="login-password"
          name="password"
          type="password"
          label={t.password}
          autoComplete="current-password"
          required
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Checkbox name="remember" label={t.remember} defaultChecked />
          <Link href="/login/oublie" className="lnk t-small">
            {t.forgot}
          </Link>
        </div>
        <Button type="submit" variant="primary" className="btn--block" busy={pending}>
          {submitLabel(t.submit)}
        </Button>
      </form>
    </div>
  );
}

function Signup({ next }: { next: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(signUpWithPassword, { status: "idle" });

  // « Changer d'adresse » : retour au formulaire, déjà rempli.
  const [corrected, setCorrected] = useState<PasswordState>();
  const fields: SignupFields = (state.status === "error" || state.status === "verify" ? state.fields : null) ?? {};

  if (state.status === "verify" && state !== corrected)
    return (
      <Answer state={state}>
        <VerifyScreen email={state.email} next={state.next} onChangeEmail={() => setCorrected(state)} />
      </Answer>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="t-2">{t.createTitle}</h2>
        <p className="t-small muted">{t.createLead}</p>
      </div>
      {state.status === "error" && (
        <Answer state={state}>
          <FormMessage tone="error">{state.message}</FormMessage>
        </Answer>
      )}
      <form action={action} className="flex flex-col gap-5">
        <input type="hidden" name="next" value={next === "/semaine" ? "/onboarding" : next} />
        <TextField
          id="signup-name"
          name="name"
          label={t.firstName}
          autoComplete="given-name"
          maxLength={60}
          defaultValue={fields.name}
          required
        />
        <TextField
          id="signup-email"
          name="email"
          type="email"
          label={t.email}
          placeholder={t.emailPlaceholder}
          autoComplete="email"
          inputMode="email"
          defaultValue={fields.email}
          autoFocus={state.status === "verify"}
          required
        />
        <TextField
          id="signup-password"
          name="password"
          type="password"
          label={t.newPassword}
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          help={t.newPasswordHelp}
          required
        />
        <TextField
          id="signup-code"
          name="code"
          label={t.assoCode}
          mono
          placeholder={t.assoCodePlaceholder}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={20}
          defaultValue={fields.code}
          help={t.assoCodeHelp}
          helpIcon="users"
        />
        <TermsCheckbox defaultChecked={fields.terms} />
        <Checkbox name="news" label={t.news} defaultChecked={fields.news} />
        <Button type="submit" variant="primary" className="btn--block" busy={pending}>
          {submitLabel(t.create)}
        </Button>
      </form>
    </div>
  );
}

function VerifyScreen({ email, next, onChangeEmail }: { email: string; next: string; onChangeEmail: () => void }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(resendSignupLink, { status: "idle" });
  return (
    <div className="flex flex-col gap-4">
      <h2 className="t-2">{t.verifyTitle}</h2>
      <FormMessage tone="success">{state.status === "sent" ? t.resent(email) : t.verifySent(email)}</FormMessage>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <p className="t-small muted">{t.verifyHint}</p>
      <form action={action}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <Button type="submit" variant="secondary" className="btn--block" busy={pending}>
          {t.resend}
        </Button>
      </form>
      <Button type="button" variant="outline" className="btn--block" onClick={onChangeEmail}>
        {t.changeEmail}
      </Button>
    </div>
  );
}

/** Case obligatoire d'acceptation des CGU (et de la politique de confidentialité), liens ouverts dans un nouvel onglet. */
export function TermsCheckbox({ defaultChecked }: { defaultChecked?: boolean }) {
  return (
    <label className="inline-flex min-h-[var(--touch-min)] items-start gap-3">
      <input
        type="checkbox"
        name="terms"
        className="cb mt-0.5 shrink-0"
        defaultChecked={defaultChecked}
        required
        data-testid="terms"
      />
      <span className="t-small">
        {t.termsPrefix}
        <Link href="/cgu" className="lnk" target="_blank">
          {t.terms}
        </Link>
        {t.termsAnd}
        <Link href="/confidentialite" className="lnk" target="_blank">
          {t.privacy}
        </Link>
        .
      </span>
    </label>
  );
}

const providers = [
  ...(FEATURES.appleSignIn ? (["apple"] as const) : []),
  ...(FEATURES.googleSignIn ? (["google"] as const) : []),
];

/** Google et Apple (selon leurs drapeaux) pour les deux onglets ; le lien magique reste proposé à la connexion. */
function Alternatives({ next, mode }: { next: string; mode: AuthMode }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signInWithEmail, { status: "idle" });
  if (mode === "signup" && !providers.length) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="t-kicker flex items-center gap-3" aria-hidden="true">
        <span className="h-[var(--bw)] flex-1 bg-line" />
        {t.or}
        <span className="h-[var(--bw)] flex-1 bg-line" />
      </div>

      {providers.map((provider) => (
        <form key={provider} action={signInWithProvider}>
          <input type="hidden" name="provider" value={provider} />
          <input type="hidden" name="next" value={next} />
          <Button type="submit" variant="outline" className="btn--block">
            {t[provider]}
          </Button>
        </form>
      ))}

      {mode === "login" &&
        (state.status === "sent" ? (
          <FormMessage tone="success">{t.sent(state.email)}</FormMessage>
        ) : (
          <form action={action} className="flex flex-col gap-3">
            <input type="hidden" name="next" value={next} />
            <TextField
              id="magic-email"
              name="email"
              type="email"
              label={t.magicEmail}
              placeholder={t.emailPlaceholder}
              autoComplete="email"
              inputMode="email"
              required
            />
            {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
            <Button type="submit" variant="secondary" className="btn--block" busy={pending}>
              {t.magicSubmit}
            </Button>
          </form>
        ))}
    </div>
  );
}
