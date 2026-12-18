import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCreatePoll} from '../src/api/pollRequest.ts';

const G = '123@g.us';

test('accepte une requête minimale et applique les valeurs par défaut', () => {
    const r = validateCreatePoll({name: ' Resto ? ', values: ['Pizza', 'Sushi']}, G);
    assert.deepEqual(r, {ok: true, value: {
        groupId: G, name: 'Resto ?', values: ['Pizza', 'Sushi'], selectableCount: 1, pin: false, pinDuration: 604800,
    }});
});

test('le groupId de la requête prime sur celui par défaut', () => {
    const r = validateCreatePoll({groupId: '999@g.us', name: 'Q', values: ['a', 'b']}, G);
    assert.equal(r.ok && r.value.groupId, '999@g.us');
});

test('refuse sans groupe', () => {
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b']}).ok, false);
});

test('refuse un corps non-objet', () => {
    assert.equal(validateCreatePoll([], G).ok, false);
    assert.equal(validateCreatePoll(null, G).ok, false);
});

test('refuse question vide, trop peu / trop d\'options, doublons', () => {
    for (const body of [
        {name: '', values: ['a', 'b']},
        {name: 'Q', values: ['a']},
        {name: 'Q', values: Array.from({length: 13}, (_, i) => `o${i}`)},
        {name: 'Q', values: ['a', 'a']},
        {name: 'Q', values: ['a', ' ']},
        {name: 'Q', values: 'a,b'},
    ]) {
        assert.equal(validateCreatePoll(body, G).ok, false, JSON.stringify(body));
    }
});

test('valide selectableCount, pin et pinDuration', () => {
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], selectableCount: 3}, G).ok, false);
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], selectableCount: 0}, G).ok, false);
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], selectableCount: 2}, G).ok, true);
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], pin: 'yes'}, G).ok, false);
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], pinDuration: 10}, G).ok, false);
    assert.equal(validateCreatePoll({name: 'Q', values: ['a', 'b'], pin: true, pinDuration: 86400}, G).ok, true);
});
