/* Privacy policy and terms of use. Public pages: Google Play and the App Store
   need a link to them, and users can read them before they register.
   Keep these texts true to what the code does. */
import type { ReactNode } from "react";

import { Hero, Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";

type Section = { h: string; p: ReactNode[] };

const UPDATED = "10 November 2026";

const PRIVACY: Record<"en" | "ar", Section[]> = {
  en: [
    { h: "Who we are", p: ["SudaPay is a digital wallet. This policy explains which data we keep, why, and your rights."] },
    { h: "Data we keep", p: [
      "Account: full name, phone number, email, date of birth, nationality and ID type.",
      "Security: your password and PIN are stored only as a one-way hash. Nobody at SudaPay can read them.",
      "Money: your balance and every transaction (amount, date, the other person, note).",
      "Messages: the SMS codes and SudaPay SMS messages of your number.",
    ] },
    { h: "Camera and photos", p: [
      "The camera is used only to scan QR codes and to take your ID photos and selfie.",
      "The ID photos and the selfie are checked on your phone. They are not uploaded or stored by SudaPay.",
    ] },
    { h: "Why we use your data", p: [
      "To create your account, move your money, show your history and receipts, protect you from fraud, and answer support questions.",
      "We do not sell your data and we do not show advertising.",
    ] },
    { h: "Who can see it", p: [
      "The person you pay or who pays you sees your name and phone number.",
      "Authorised SudaPay staff can see accounts and balances to give support, stop fraud and follow the law.",
      "Hosting companies store the data for us on secure servers (HTTPS everywhere).",
    ] },
    { h: "How long we keep it", p: [
      "While your account is open. Money records are kept after an account is closed, because financial laws require it, but without your name and phone number.",
    ] },
    { h: "Your rights", p: [
      "You can see your data in the app, change your password and PIN, and delete your account in Settings at any time.",
    ] },
    { h: "Contact", p: ["Use Help and support in Settings."] },
  ],
  ar: [
    { h: "من نحن", p: ["SudaPay محفظة رقمية. توضح هذه السياسة البيانات التي نحتفظ بها، ولماذا، وما هي حقوقك."] },
    { h: "البيانات التي نحتفظ بها", p: [
      "الحساب: الاسم الكامل ورقم الهاتف والبريد الإلكتروني وتاريخ الميلاد والجنسية ونوع الهوية.",
      "الأمان: كلمة المرور والرقم السري محفوظان بشكل مشفّر لا يمكن عكسه. لا أحد في SudaPay يستطيع قراءتهما.",
      "الأموال: رصيدك وكل معاملة (المبلغ والتاريخ والطرف الآخر والملاحظة).",
      "الرسائل: رموز التحقق ورسائل SudaPay الخاصة برقمك.",
    ] },
    { h: "الكاميرا والصور", p: [
      "تُستخدم الكاميرا فقط لمسح رموز QR والتقاط صور الهوية والسيلفي.",
      "صور الهوية والسيلفي تُفحص على هاتفك، ولا يتم رفعها أو حفظها لدى SudaPay.",
    ] },
    { h: "لماذا نستخدم بياناتك", p: [
      "لإنشاء حسابك، وتحويل أموالك، وعرض سجلك وإيصالاتك، وحمايتك من الاحتيال، والرد على طلبات الدعم.",
      "لا نبيع بياناتك ولا نعرض إعلانات.",
    ] },
    { h: "من يستطيع رؤيتها", p: [
      "الشخص الذي تدفع له أو يدفع لك يرى اسمك ورقم هاتفك.",
      "موظفو SudaPay المخوّلون يرون الحسابات والأرصدة لتقديم الدعم ومنع الاحتيال والالتزام بالقانون.",
      "شركات الاستضافة تحفظ البيانات لنا على خوادم آمنة (اتصال HTTPS دائماً).",
    ] },
    { h: "مدة الاحتفاظ", p: [
      "طوال فترة حسابك. وبعد حذف الحساب تبقى سجلات الأموال لأن القوانين المالية تطلب ذلك، لكن بدون اسمك ورقم هاتفك.",
    ] },
    { h: "حقوقك", p: [
      "يمكنك رؤية بياناتك في التطبيق، وتغيير كلمة المرور والرقم السري، وحذف حسابك من الإعدادات في أي وقت.",
    ] },
    { h: "التواصل", p: ["استخدم «المساعدة والدعم» في الإعدادات."] },
  ],
};

const TERMS: Record<"en" | "ar", Section[]> = {
  en: [
    { h: "Using SudaPay", p: ["You must be 18 or older and use your own phone number and true details. One account per person."] },
    { h: "Keep your account safe", p: [
      "Never share your password, PIN or SMS codes. SudaPay will never ask for them.",
      "You are responsible for payments made with your PIN. Tell us at once if your phone is lost.",
    ] },
    { h: "Payments", p: [
      "Check the name before you pay. A completed payment cannot be cancelled by SudaPay.",
      "Limits apply: at most 500,000 SDG per payment and 1,000,000 SDG per day.",
    ] },
    { h: "Not allowed", p: ["Fraud, money laundering, or using SudaPay for anything against the law. We may freeze accounts that break these rules."] },
    { h: "Service", p: ["We work to keep SudaPay available, but it can stop for maintenance. Your balance stays safe during maintenance."] },
    { h: "Changes", p: ["We may update these terms. The app will show the new date."] },
  ],
  ar: [
    { h: "استخدام SudaPay", p: ["يجب أن يكون عمرك 18 سنة أو أكثر، وأن تستخدم رقم هاتفك وبياناتك الصحيحة. حساب واحد لكل شخص."] },
    { h: "حافظ على حسابك", p: [
      "لا تشارك كلمة المرور أو الرقم السري أو رموز التحقق مع أي شخص. SudaPay لن يطلبها منك أبداً.",
      "أنت مسؤول عن المدفوعات التي تتم برقمك السري. أبلغنا فوراً إذا فقدت هاتفك.",
    ] },
    { h: "المدفوعات", p: [
      "تأكد من الاسم قبل الدفع. لا يستطيع SudaPay إلغاء دفعة مكتملة.",
      "توجد حدود: 500,000 جنيه كحد أقصى للدفعة الواحدة، و1,000,000 جنيه في اليوم.",
    ] },
    { h: "غير مسموح", p: ["الاحتيال أو غسل الأموال أو استخدام SudaPay في أي شيء مخالف للقانون. قد نجمّد الحسابات التي تخالف ذلك."] },
    { h: "الخدمة", p: ["نعمل على أن يبقى SudaPay متاحاً دائماً، لكنه قد يتوقف للصيانة. رصيدك يبقى في أمان أثناء الصيانة."] },
    { h: "التعديلات", p: ["قد نحدّث هذه الشروط، وسيظهر التاريخ الجديد في التطبيق."] },
  ],
};

function LegalPage({ title, sections }: { title: string; sections: Section[] }) {
  const { t } = useI18n();
  return (
    <Screen>
      <Hero back title={title} sub={t("legal.updated", { date: UPDATED })} />
      <div className="pad-x legal">
        {sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p.map((p, i) => <p key={i}>{p}</p>)}
          </section>
        ))}
      </div>
    </Screen>
  );
}

export function PrivacyPolicy() {
  const { t, lang } = useI18n();
  return <LegalPage title={t("legal.privacy")} sections={PRIVACY[lang]} />;
}

export function Terms() {
  const { t, lang } = useI18n();
  return <LegalPage title={t("legal.terms")} sections={TERMS[lang]} />;
}
