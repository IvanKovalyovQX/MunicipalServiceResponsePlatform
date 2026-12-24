import { expect, test } from 'vitest';
import { transliterate } from './transliterate.ts';

/** The examples published with the resolution. */
const EXAMPLES = `Алушта Alushta, Андрій Andrii, Борщагівка Borshchahivka, Вінниця Vinnytsia,
  Володимир Volodymyr, Гадяч Hadiach, Богдан Bohdan, Згурський Zghurskyi, Ґалаґан Galagan,
  Ґорґани Gorgany, Донецьк Donetsk, Дмитро Dmytro, Рівне Rivne, Есмань Esman, Єнакієве Yenakiieve,
  Гаєвич Haievych, Короп’є Koropie, Житомир Zhytomyr, Жежелів Zhezheliv, Закарпаття Zakarpattia,
  Медвин Medvyn, Михайленко Mykhailenko, Іващенко Ivashchenko, Їжакевич Yizhakevych,
  Кадиївка Kadyivka, Мар'їне Marine, Йосипівка Yosypivka, Стрий Stryi, Олексій Oleksii, Київ Kyiv,
  Лебедин Lebedyn, Миколаїв Mykolaiv, Ніжин Nizhyn, Наталія Nataliia, Одеса Odesa, Полтава Poltava,
  Решетилівка Reshetylivka, Суми Sumy, Соломія Solomiia, Тернопіль Ternopil, Троць Trots,
  Ужгород Uzhhorod, Уляна Uliana, Фастів Fastiv, Харків Kharkiv,
  Стеценко Stetsenko, Чернівці Chernivtsi, Шевченко Shevchenko, Шостка Shostka, Кишеньки Kyshenky,
  Щербухи Shcherbukhy, Гоща Hoshcha, Юрій Yurii, Корюківка Koriukivka, Яготин Yahotyn,
  Костянтин Kostiantyn, Знам’янка Znamianka, Феодосія Feodosiia, Згорани Zghorany, Розгон Rozghon`
  .split(',')
  .map((pair) =>
    pair
      .trim()
      .replaceAll('_', ' ')
      .split(/ (?=[A-Z][a-z]+(?: [A-Z][a-z]+)?$)/),
  );

test.each(EXAMPLES)('AC-20, NFR-01: %s is %s', (source, expected) => {
  expect(transliterate(source)).toBe(expected);
});

test.each([
  ['вулиця Західна', 'vulytsia Zakhidna'],
  ['вулиця Мар’яна Ґудзя', 'vulytsia Mariana Gudzia'],
  ['Біла Церква', 'Bila Tserkva'],
  ['7-В', '7-V'],
  ['ЩО', 'SHCHO'],
  ['Завод "Маяк" №3, Main st.', 'Zavod "Maiak" №3, Main st.'],
])('AC-20: %s becomes %s', (source, expected) => {
  expect(transliterate(source)).toBe(expected);
});
