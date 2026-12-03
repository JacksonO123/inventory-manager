// The 3 new JSX entries NOT covered by the scaffold (pending/translations.mjs):
// ItemCalendar damaged/unavailable + 2 QrVerifyLogin strings.
// All 20 locales (en + 19, with el Greek instead of th).
const v1 = { i: 1, k: "_gt_value_1", v: "v" };
const v2 = { i: 2, k: "_gt_value_2", v: "v" };
const span = (c) => ({ t: "span", i: 1, c });

export default [
  {
    id: "item-damaged-unavailable",
    jsx: "<T>This item is damaged or unavailable, so it can&apos;t be reserved right now.</T>",
    targets: {
      en: "This item is damaged or unavailable, so it can't be reserved right now.",
      zh: "此物品已损坏或不可用，因此目前无法预订。",
      hi: "यह आइटम खराब या अनुपलब्ध है, इसलिए इसे अभी रिज़र्व नहीं किया जा सकता।",
      es: "Este artículo está dañado o no está disponible, por lo que no se puede reservar ahora mismo.",
      fr: "Cet article est endommagé ou indisponible, il ne peut donc pas être réservé pour le moment.",
      bn: "এই আইটেমটি নষ্ট বা অনুপলব্ধ, তাই এখন এটি বুক করা যাবে না।",
      pt: "Este item está danificado ou indisponível, portanto não pode ser reservado no momento.",
      ru: "Этот предмет повреждён или недоступен, поэтому его нельзя забронировать прямо сейчас.",
      id: "Item ini rusak atau tidak tersedia, jadi tidak bisa dipesan untuk saat ini.",
      de: "Dieser Artikel ist beschädigt oder nicht verfügbar und kann daher derzeit nicht reserviert werden.",
      ja: "このアイテムは破損または利用できないため、現在予約できません。",
      tr: "Bu eşya hasarlı veya kullanılamıyor, bu yüzden şu anda rezervasyon yapılamıyor.",
      vi: "Vật phẩm này bị hỏng hoặc không khả dụng, vì vậy hiện không thể đặt chỗ.",
      ko: "이 아이템은 손상되었거나 사용할 수 없으므로 현재 예약할 수 없습니다.",
      it: "Questo articolo è danneggiato o non disponibile, quindi non può essere prenotato al momento.",
      el: "Αυτό το αντικείμενο είναι κατεστραμμένο ή μη διαθέσιμο, οπότε δεν μπορεί να κρατηθεί αυτή τη στιγμή.",
      pl: "Ten przedmiot jest uszkodzony lub niedostępny, więc nie można go zarezerwować w tej chwili.",
      nl: "Dit item is beschadigd of niet beschikbaar, dus het kan op dit moment niet gereserveerd worden.",
      uk: "Цей предмет пошкоджено або він недоступний, тому його не можна забронювати прямо зараз.",
      ro: "Acest articol este deteriorat sau indisponibil, deci nu poate fi rezervat în acest moment."
    }
  },
  {
    id: "sign-in-to-check-out",
    jsx: "<T>Sign in to check out</T>",
    targets: {
      en: "Sign in to check out",
      zh: "登录以借出",
      hi: "चेक आउट करने के लिए साइन इन करें",
      es: "Inicia sesión para descontar",
      fr: "Connectez-vous pour retirer",
      bn: "চেক আউট করতে সাইন ইন করুন",
      pt: "Entre para retirar",
      ru: "Войдите, чтобы выдать",
      id: "Masuk untuk checkout",
      de: "Anmelden zum Ausleihen",
      ja: "チェックアウトにログイン",
      tr: "Çıkış yapmak için giriş yapın",
      vi: "Đăng nhập để trả lại",
      ko: "체크아웃하려면 로그인",
      it: "Accedi per prelevare",
      el: "Συνδεθείτε για έκδοση",
      pl: "Zaloguj się, aby wypożyczyć",
      nl: "Log in om uit te lenen",
      uk: "Увійдіть, щоб видати",
      ro: "Conectați-vă pentru a deconta"
    }
  },
  {
    id: "sign-in-to-verify",
    jsx: "<T>Sign in to verify your identity and check out this item.</T>",
    targets: {
      en: "Sign in to verify your identity and check out this item.",
      zh: "登录以验证您的身份并借出该物品。",
      hi: "अपनी पहचान सत्यापित करने और इस आइटम का चेक आउट करने के लिए साइन इन करें।",
      es: "Inicia sesión para verificar tu identidad y descontar este artículo.",
      fr: "Connectez-vous pour vérifier votre identité et retirer cet article.",
      bn: "আপনার পরিচয় যাচাই করতে এবং এই আইটেমটি চেক আউট করতে সাইন ইন করুন।",
      pt: "Entre para verificar sua identidade e retirar este item.",
      ru: "Войдите, чтобы подтвердить свою личность и выдать этот предмет.",
      id: "Masuk untuk memverifikasi identitas Anda dan checkout item ini.",
      de: "Melde dich an, um deine Identität zu bestätigen und diesen Artikel auszuleihen.",
      ja: "アイデンティティを確認してこのアイテムをチェックアウトするには、ログインしてください。",
      tr: "Kimliğinizi doğrulamak ve bu eşyayı ödünç almak için giriş yapın.",
      vi: "Đăng nhập để xác minh danh tính của bạn và trả vật phẩm này.",
      ko: "신원을 확인하고 이 아이템을 체크아웃하려면 로그인하세요.",
      it: "Accedi per verificare la tua identità e prelevare questo articolo.",
      el: "Συνδεθείτε για να επαληθεύσετε την ταυτότητά σας και να εκδώσετε αυτό το αντικείμενο.",
      pl: "Zaloguj się, aby zweryfikować tożsamość i wypożyczyć ten przedmiot.",
      nl: "Log in om je identiteit te verifiëren en dit item uit te lenen.",
      uk: "Увійдіть, щоб підтвердити свою особу та видати цей предмет.",
      ro: "Conectați-vă pentru a vă verifica identitatea și pentru a deconta acest articol."
    }
  }
];
