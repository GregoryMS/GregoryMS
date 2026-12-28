import nspell from 'nspell';
import aff from '../node_modules/dictionary-en-gb/index.aff';
import dic from '../node_modules/dictionary-en-gb/index.dic';

const dictionary = nspell(aff, dic);
dictionary.add('Gregle');
dictionary.add('Nextcloud');

function suggest(word) {
  if (!word || word.length > 32 || dictionary.correct(word)) return [];
  const lower = word.toLowerCase();
  const choices = dictionary.suggest(lower);
  // Rank common transpositions above unrelated one-character substitutions.
  for (let i = 0; i + 1 < lower.length; i++) {
    const swapped = lower.slice(0, i) + lower[i+1] + lower[i] + lower.slice(i+2);
    if (dictionary.correct(swapped)) choices.unshift(swapped);
  }
  const british = lower.replace(/or(s|ed|ing)?$/, 'our$1');
  if (british !== lower && choices.includes(british)) choices.unshift(british);
  const capital = word[0] === word[0].toUpperCase();
  const caps = word === word.toUpperCase();
  return [...new Set(choices.map(choice => {
    if (word.includes('’')) choice = choice.replaceAll("'", '’');
    if (caps) return choice.toUpperCase();
    return capital ? choice[0].toUpperCase() + choice.slice(1) : choice;
  }))].filter(choice => choice !== word).slice(0, 3);
}

self.onmessage = ({data: {id, word}}) => {
  self.postMessage({id, suggestions: suggest(word)});
};
