import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { Field, PasswordField } from "../../components/Field";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import type { TKey } from "../../i18n/en";
import { checkDob, checkEmail, checkFullName, checkPassword, maxDob } from "../../lib/validate";
import { useReg } from "./RegisterFlow";

type Errors = Partial<Record<"fullName" | "email" | "dob" | "password" | "confirm", TKey>>;

export default function PersonalStep() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { data, update } = useReg();
  const needPassword = !!(useLocation().state as { needPassword?: boolean } | null)?.needPassword;
  const [form, setForm] = useState({
    fullName: data.fullName, email: data.email, dob: data.dob, password: data.password, confirm: data.password,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState(false);

  const validate = (f = form): Errors => {
    const e: Errors = {};
    const name = checkFullName(f.fullName); if (name) e.fullName = name;
    const email = checkEmail(f.email); if (email) e.email = email;
    const dob = checkDob(f.dob); if (dob) e.dob = dob;
    const pass = checkPassword(f.password); if (pass) e.password = pass;
    if (!pass && f.confirm !== f.password) e.confirm = "val.passwordMatch";
    return e;
  };

  const set = (key: keyof typeof form) => (ev: ChangeEvent<HTMLInputElement>) => {
    const next = { ...form, [key]: ev.target.value };
    setForm(next);
    if (touched) setErrors(validate(next)); // live feedback after the first try
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTouched(true);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    update({
      fullName: form.fullName.trim().replace(/\s+/g, " "),
      email: form.email.trim().toLowerCase(),
      dob: form.dob,
      password: form.password,
    });
    navigate("/register/email"); // confirm the email with a code first
  };

  const err = (k: keyof Errors) => (errors[k] ? t(errors[k]!) : null);

  return (
    <Screen>
      <Hero back="/register/otp" title={t("reg.personal.title")}>
        <Steps step={3} />
      </Hero>
      <form className="pad-x grow" onSubmit={submit} noValidate>
        {needPassword && <Notice>{t("reg.personal.passwordAgain")}</Notice>}
        <Field label={t("reg.personal.name")} value={form.fullName} onChange={set("fullName")}
               placeholder={t("reg.personal.namePh")} autoComplete="name" error={err("fullName")} maxLength={100} />
        <Field label={t("reg.personal.email")} type="email" dir="ltr" value={form.email} onChange={set("email")}
               placeholder="ahmed@example.com" autoComplete="email" inputMode="email" error={err("email")} maxLength={120} />
        <Field label={t("reg.personal.dob")} type="date" value={form.dob} onChange={set("dob")}
               max={maxDob()} min="1906-01-01" autoComplete="bday" error={err("dob")} />
        <PasswordField label={t("reg.personal.password")} value={form.password} onChange={set("password")}
                       autoComplete="new-password" hint={t("reg.personal.passwordHint")} error={err("password")} />
        <PasswordField label={t("reg.personal.confirm")} value={form.confirm} onChange={set("confirm")}
                       autoComplete="new-password" error={err("confirm")} />
        <div className="bottom-actions">
          <Button type="submit">{t("common.continue")}</Button>
        </div>
      </form>
    </Screen>
  );
}
