# API zdarzeń meczu

`/api/admin/matches/{id}/events` — wymaga istniejącej sesji użytkownika z aktywną rolą ADMIN lub EDITOR (cookies aplikacji). Nie używa klucza API ani nie udostępnia klucza Supabase. Wdrożenie zwykłego kodu aplikacji wystarcza; brak migracji bazy.

## GET

Zwraca `{ match, players, events }`: dane identyfikujące mecz, piłkarzy przypisanych do składów (w tym `person_id`, `person_name`, `birth_date`, `team_id`, `squad_role`) i dotychczasowe zdarzenia. Nazwy służą do rozpoznania osoby; zapis używa istniejących UUID. API nie rozstrzyga transkrypcji ani nie tworzy osób i składów.

## POST

Wyłącznie początkowy import do meczu bez zdarzeń. Istniejące wpisy powodują 409; API niczego nie usuwa ani nie nadpisuje. Jedna instrukcja INSERT zapisuje cały zestaw lub żaden wiersz. Stałe identyfikatory importu zabezpieczają przed powieleniem przy równoczesnym ponowieniu tego endpointu. Nie gwarantuje to blokady równoczesnego ręcznego zapisu formularzem — podczas importu nie edytuj zdarzeń w drugiej karcie.

Żądanie JSON musi pochodzić z tej samej domeny (`Origin` zgodny z adresem aplikacji). Przykład wywołania z zalogowanej karty aplikacji:

```js
await fetch(`/api/admin/matches/${matchId}/events`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    dryRun: true,
    events: [{
      event_type: 'GOAL', minute: 18, minute_extra: null,
      team_id: homeTeamId, primary_person_id: scorerId,
      secondary_person_id: assistId, notes: null
    }]
  })
})
```

`dryRun: true` sprawdza dane bez zapisu. Zapis: identyczne żądanie z `dryRun: false` (lub bez tego pola). Kolejność tablicy wyznacza `event_order`; zachowaj chronologię i kolejność zdarzeń w tej samej minucie. Nie przekazuj identyfikatorów zdarzeń ani innych pól meczu.

Typy: GOAL, OWN_GOAL, PENALTY_GOAL, YELLOW_CARD, SECOND_YELLOW_CARD, RED_CARD, SUBSTITUTION, MATCH_PENALTY_SAVED, MATCH_PENALTY_MISSED, PENALTY_SHOOTOUT_SCORED, PENALTY_SHOOTOUT_MISSED, PENALTY_SHOOTOUT_SAVED.

- GOAL: primary = strzelec, secondary = asystent lub null.
- OWN_GOAL: team = beneficjent gola; primary = zawodnik przeciwnej drużyny; secondary = null.
- SUBSTITUTION: primary = schodzący; secondary = wchodzący. Zejście bez zmiennika wymaga null i `confirmWithoutReplacement: true` w żądaniu.
- MATCH_PENALTY_SAVED: primary = wykonawca; secondary = bramkarz przeciwnej drużyny lub null.
- Pozostałe: primary = wykonawca/ukarany; secondary = null.
- Doliczony czas: np. `minute: 45, minute_extra: 2`; obsługiwane podstawy 45/90/105/120. Nieznana minuta nie jest zamieniana na 0: dozwolona wyłącznie dla YELLOW_CARD jako `minute: null` (wtedy `minute_extra: null`). Pozostałe zdarzenia, w tym SECOND_YELLOW_CARD, wymagają minuty.
- Seria karnych: techniczna minuta 121 zgodnie z formularzem aplikacji, kolejność prób przez kolejność tablicy. To nie rzeczywista minuta wykonania karnego.

Odpowiedzi: 200 odczyt/dry run; 201 zapis; 400 nieprawidłowy JSON/UUID; 401 brak dostępu; 403 niezgodne Origin; 404 brak meczu; 409 istniejące zdarzenia/konflikt importu; 415 zły Content-Type; 422 błędy walidacji; 500 błąd serwera. Po utracie odpowiedzi sprawdź GET przed ponowieniem. Odpowiedź `saved: true` z ostrzeżeniem oznacza udany zapis i problem odświeżenia cache.

Walidacja obejmuje strukturę, typy, czas, drużyny, przynależność osób do składów i duplikaty. Ocena źródeł, dopasowanie nazwisk, zgodność pełnego przebiegu zmian i wyniku z zatwierdzonym opracowaniem pozostają zadaniem skilla. API nie wprowadza dodatkowych ograniczeń historycznych dotyczących zmian i ponownych wejść.
