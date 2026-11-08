/* A box that opens the camera (on phones) or the file picker (on computers)
   and shows the photo. Photos are checked here and kept in memory only:
   identity verification is SIMULATED, nothing is uploaded. */
import { useEffect, useId, useState } from "react";

import { Icon } from "../../components/Icon";
import { useI18n } from "../../i18n/I18nProvider";

const MAX_BYTES = 10 * 1024 * 1024;

type Props = {
  label: string;
  facing: "environment" | "user"; // back camera for ID, front camera for selfie
  round?: boolean;
  onChange: (ok: boolean) => void;
  onError: (msg: string | null) => void;
};

export function PhotoSlot({ label, facing, round = false, onChange, onError }: Props) {
  const { t } = useI18n();
  const id = useId();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) {
      onError(t("reg.photo.badType"));
      return;
    }
    if (file.size > MAX_BYTES) {
      onError(t("reg.photo.tooBig"));
      return;
    }
    onError(null);
    setUrl(URL.createObjectURL(file));
    onChange(true);
  };

  return (
    <label htmlFor={id} className={`photo-slot ${round ? "round" : ""} ${url ? "has" : ""}`}>
      {url ? (
        <img src={url} alt={label} />
      ) : (
        <span className="photo-empty">
          <Icon name={facing === "user" ? "selfie" : "camera"} size={30} />
          <b>{label}</b>
          <small>{t("reg.idphoto.take")}</small>
        </span>
      )}
      {url && <span className="photo-ok"><Icon name="check" size={16} /></span>}
      {!url && <span className="scan-line" aria-hidden="true" />}
      <input
        id={id}
        type="file"
        accept="image/*"
        capture={facing}
        className="sr-only"
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </label>
  );
}
