/** Cabinet of Ministers of Ukraine, resolution No. 55 of 27 January 2010. */
const LETTERS: Readonly<Record<string, string>> = {
  ...{ а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z' },
  ...{ и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p' },
  ...{ р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh' },
  ...{ щ: 'shch', ь: '', ю: 'iu', я: 'ia' },
};
const AT_WORD_START: Readonly<Record<string, string>> = {
  ...{ є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' },
};
const WORD = /[\p{Script=Cyrillic}\p{M}'’ʼ‘′]+/gu;
const isUpper = (letter: string | undefined) =>
  letter !== undefined && letter !== letter.toLowerCase();

function word(source: string): string {
  const letters = [...source.replace(/['’ʼ‘′]/g, '')];
  return letters
    .map((letter, i) => {
      const lower = letter.toLowerCase();
      const isZgh = lower === 'г' && letters[i - 1]?.toLowerCase() === 'з';
      const latin = isZgh ? 'gh' : ((i === 0 ? AT_WORD_START[lower] : undefined) ?? LETTERS[lower]);
      if (latin === undefined) return letter;
      if (!isUpper(letter)) return latin;
      // `ЩО` is `SHCHO`, but `Що` is `Shcho`.
      const isAcronym = isUpper(letters[i + 1]) || isUpper(letters[i - 1]);
      return isAcronym ? latin.toUpperCase() : latin.charAt(0).toUpperCase() + latin.slice(1);
    })
    .join('');
}

/** Letters that are not Ukrainian are kept as they are. */
export const transliterate = (text: string): string =>
  text.normalize('NFC').replace(WORD, (source) =>
    // Quotation marks around a word look like apostrophes inside it.
    source.replace(/[\p{Script=Cyrillic}\p{M}]+(?:['’ʼ‘′][\p{Script=Cyrillic}\p{M}]+)*/gu, word),
  );
