/**
 * ─────────────────────────────────────────────────────────────
 *  Pelin'e özel ayarlar — bu dosyayı sen dolduracaksın.
 * ─────────────────────────────────────────────────────────────
 *
 *  • name: karşılama mesajında görünen isim.
 *  • letter: uygulama ilk açıldığında çıkan mektup. Boş bırakırsan mektup çıkmaz.
 *    Satır atlamak için normal Enter kullanabilirsin (` işaretleri arasında).
 *  • birthday / anniversary: "AA-GG" biçiminde (ör. "03-14" = 14 Mart).
 *    O gün uygulama açılınca konfeti ve aşağıdaki mesaj çıkar. Boşsa çıkmaz.
 *  • specialDays: istediğin kadar başka gün ekleyebilirsin.
 */
export const personal = {
  name: 'Pelin',

  letter: `Bu defteri sana kendi ellerimle yaptım. Her rengini, her stickerını, her küçük kalbi seni düşünerek koydum.

Belki bir gün ders notların dolacak buraya, belki planların, belki de kimseye söylemediğin şeyler. Ne yazarsan yaz, bil ki bu sayfaların her birinin arkasında seni çok seven biri var.

Sayfalar hiç bitmiyor, fark ettin mi? Bunu bilerek yaptım. Çünkü seninle yazacağımız hikâyenin de bitmesini istemiyorum.

İyi ki varsın Pelin. İyi ki benimlesin.`,
  letterSignature: 'Seni çok seven sevgilin ♥',

  birthday: '', // "AA-GG"
  birthdayMessage: 'İyi ki doğdun Pelin! 🎂\nDünyaya geldiğin gün, benim de en güzel günüm oldu. Nice mutlu yaşlara, hep birlikte.',

  anniversary: '', // "AA-GG"
  anniversaryMessage: 'Bir yıl daha seninle 💕\nHer günü yeniden seçerdim. Yıldönümümüz kutlu olsun sevgilim.',

  specialDays: [] as { date: string; message: string }[],
};
