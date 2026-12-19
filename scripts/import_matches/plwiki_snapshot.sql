-- Obraz bazy dla stage1_poland_matches_plwiki.py (tylko odczyt). Uruchomienie:
--   supabase db query --remote --read-only -f scripts/import_matches/plwiki_snapshot.sql -o json > scripts/import_matches/output/plwiki_snapshot.json
SELECT jsonb_build_object(
  'countries', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)) FROM public."tbl_Countries" AS c),
  'teams', (SELECT jsonb_agg(jsonb_build_object('id', t.id, 'country_id', t.country_id, 'club_id', t.club_id))
            FROM public."tbl_Teams" AS t WHERE t.club_id IS NULL),
  'cities', (SELECT jsonb_agg(jsonb_build_object('id', ci.id, 'city_name', ci.city_name, 'current_country_id', ci.current_country_id))
             FROM public."tbl_Cities" AS ci),
  'city_periods', (SELECT jsonb_agg(jsonb_build_object('city_id', p.city_id, 'country_id', p.country_id,
                                                       'valid_from', p.valid_from, 'valid_to', p.valid_to))
                   FROM public."tbl_City_Country_Periods" AS p),
  'competitions', (SELECT jsonb_agg(jsonb_build_object('id', co.id, 'name', co.name)) FROM public."tbl_Competitions" AS co),
  'levels', (SELECT jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name)) FROM public."tbl_Match_Levels" AS l),
  'matches', (SELECT jsonb_agg(jsonb_build_object('id', m.id, 'match_date', m.match_date, 'home_team_id', m.home_team_id, 'away_team_id', m.away_team_id))
              FROM public."tbl_Matches" AS m)
)::text AS snapshot;
