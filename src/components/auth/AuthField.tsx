"use client";

import { type ComponentProps, useEffect, useRef, useState } from "react";
import { TextField } from "@/components/ui/Field";
import { fr } from "@/i18n/fr";

const t = fr.login;

const nativeMessage = (input: HTMLInputElement) =>
  input.validity.valueMissing
    ? t.required
    : input.validity.typeMismatch
      ? t.invalidEmail
      : input.validity.tooShort
        ? t.passwordTooShort
        : input.validationMessage;

/** Champ des écrans de connexion : une erreur (du navigateur ou du serveur) le fait trembler et s'écrit dessous. */
export function AuthField({
  failure,
  ...props
}: Omit<ComponentProps<typeof TextField>, "error"> & {
  /** Erreur du serveur sur ce champ : un nouvel objet à chaque envoi refait trembler le champ. */
  failure?: { message: string };
}) {
  const [error, setError] = useState(failure);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setError(failure);
    if (failure) box.current?.querySelector("input")?.focus(); // amène le message à l'écran
  }, [failure]);
  useEffect(() => {
    if (!error || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.current?.querySelector("input")?.animate(
      [0, -8, 8, -6, 6, -4, 4, -2, 0].map((x) => ({
        transform: `translateX(${x}px)`,
        easing: "steps(2, end)",
      })),
      400,
    );
  }, [error]);

  return (
    <div ref={box}>
      <TextField
        {...props}
        error={error?.message}
        onInput={() => setError(undefined)}
        onInvalid={(e) => {
          e.preventDefault(); // pas de bulle du navigateur : le message s'écrit sous le champ
          const input = e.currentTarget;
          setError({ message: nativeMessage(input) });
          if (input.form?.querySelector("input:invalid") === input) setTimeout(() => input.focus());
        }}
      />
    </div>
  );
}
