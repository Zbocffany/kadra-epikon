-- 107_city_coordinates_fill.sql
--
-- Wypełnienie współrzędnych miast (kolumny z 106) z Wikidata: 446 miast — miasta meczów i miasta urodzenia
-- reprezentantów Polski. Punkt sprawdzony skryptem na kształtach mapy serwisu (kraj miasta; w Polsce — województwo);
-- identyfikator: artykuł polskiej Wikipedii o tej nazwie; niejednoznaczne (strony ujednoznaczniające) — według artykułu
-- o piłkarzu urodzonym w tym miejscu albo stadionu meczu; Walentynowo (Józef Dankowski; dwie wsie, Wikipedia nie
-- rozstrzyga) — wieś w kujawsko-pomorskim, ustalone ręcznie, z województwem w tbl_Cities. Pozostałe miasta
-- (urodzenia zawodników rywali, kluby) — później, tym samym sposobem albo z admina.
-- Do publicznych zbiorów danych współrzędne trafią z mapą miast (osobna migracja z nowym formatem katalogu).
-- Nadpisuje tylko puste pola: ręcznie wpisanych współrzędnych nie rusza.

BEGIN;

UPDATE public."tbl_Cities" AS c
SET latitude = v.latitude, longitude = v.longitude, wikidata_id = v.wikidata_id
FROM (VALUES
  ('1a09c3ca-5650-4dd9-bd6d-90384b703aa8'::uuid, 43.37111, -8.39611, 'Q8757'), -- A Coruna, Hiszpania
  ('aae01f34-ac05-45b1-8630-d43b264950c6'::uuid, 24.45111, 54.39694, 'Q1519'), -- Abu Zabi, Zjednoczone Emiraty Arabskie
  ('1a1db1b1-dd20-4757-a964-f7f4509e6881'::uuid, 36.98636, 35.32529, 'Q38545'), -- Adana, Turcja
  ('03d0340b-8f01-4693-85c8-e5d7b4d4ad79'::uuid, 34.98992, 34.00063, 'Q393593'), -- Ajia Napa, Cypr
  ('96a5f795-0a7a-45c7-92a5-669f35e5935b'::uuid, 51.81667, 19.30000, 'Q664371'), -- Aleksandrów Łódzki, Polska
  ('dafe266a-1d17-442b-ade8-4cb793c1d25f'::uuid, 36.77639, 3.05861, 'Q3561'), -- Algier, Algieria
  ('e4aeafe8-0c3f-4550-ba26-f8aa955480a9'::uuid, 38.34528, -0.48306, 'Q11959'), -- Alicante, Hiszpania
  ('55359125-e820-4e4d-a31e-dd2606d0b7f0'::uuid, 43.24000, 76.91500, 'Q35493'), -- Ałmaty, Kazachstan
  ('58db204a-2450-4c38-93ab-42fc92ed7267'::uuid, 52.36667, 4.88333, 'Q727'), -- Amsterdam, Holandia
  ('51799605-1109-4144-9ae3-3ceb910b3c4b'::uuid, 42.50722, 1.52222, 'Q1863'), -- Andora, Andora
  ('e5044b42-b2dc-4ee4-85ee-1583f0a99736'::uuid, 49.86667, 19.33333, 'Q984857'), -- Andrychów, Polska
  ('77d0181d-3f3f-4944-8fa7-f3a0478c96db'::uuid, 36.90812, 30.69556, 'Q6487'), -- Antalya, Turcja
  ('cc4ed926-8e9a-47ea-9822-0e400455605b'::uuid, 25.29194, 51.42444, 'Q18576873'), -- Ar-Rajjan, Katar
  ('0a474df3-9f66-4339-a9a2-8befb17dfcdf'::uuid, 51.13333, 71.43333, 'Q1520'), -- Astana, Kazachstan
  ('31f2ecd7-4f0d-4b25-9492-f8614497ed7d'::uuid, -25.28000, -57.63444, 'Q2933'), -- Asuncion, Paragwaj
  ('2993cd3d-ef7a-4f15-a521-655b5fb95079'::uuid, 37.98417, 23.72806, 'Q1524'), -- Ateny, Grecja
  ('9b00df57-055c-4d28-8126-475496da3f4e'::uuid, 48.36889, 10.89778, 'Q2749'), -- Augsburg, Niemcy
  ('dd1a9db8-5e8e-4a0b-9c5a-5397b14c7b48'::uuid, 33.31528, 44.36611, 'Q1530'), -- Bagdad, Irak
  ('111ea164-e02b-4e48-a482-a454c875fe6c'::uuid, 40.36666, 49.83518, 'Q9248'), -- Baku, Azerbejdżan
  ('e72b384e-9d8e-4c6f-82b0-5fae97539354'::uuid, 13.75000, 100.51667, 'Q1861'), -- Bangkok, Tajlandia
  ('bbf87d02-cca1-4e57-a127-4e8728acbad7'::uuid, 41.38250, 2.17694, 'Q1492'), -- Barcelona, Hiszpania
  ('58ebbafe-5f08-45ed-81e2-e66a0fb3eecf'::uuid, 53.00000, 15.20000, 'Q808344'), -- Barlinek, Polska
  ('85af36cd-ce3a-4abc-b42d-e6e095593892'::uuid, 47.55806, 7.58778, 'Q78'), -- Bazylea, Szwajcaria
  ('409b83ad-623f-4432-81db-d569e84cee0e'::uuid, 54.59667, -5.93000, 'Q10686'), -- Belfast, Irlandia Północna
  ('d54915bf-a648-4b60-972b-14bf3c256d5f'::uuid, 44.81778, 20.45694, 'Q3711'), -- Belgrad, Serbia
  ('2f27438d-97c4-4a1c-951a-01323b13410c'::uuid, 51.36667, 19.36667, 'Q157992'), -- Bełchatów, Polska
  ('af7d5a0d-02f8-415e-82a5-bbbc385235b4'::uuid, 52.51667, 13.38333, 'Q64'), -- Berlin, Niemcy
  ('361e2b2d-2eb6-4233-92a8-ba0609697ba9'::uuid, 49.89639, 19.05944, 'Q3872982'), -- Bestwina, Polska
  ('f1e5aa99-3467-41b9-9219-9eceb3dbea06'::uuid, 50.32500, 19.13333, 'Q461513'), -- Będzin, Polska
  ('46ee98e6-948d-4429-87de-cca3ef3fcc34'::uuid, 52.03333, 23.13333, 'Q209932'), -- Biała Podlaska, Polska
  ('15a57f76-89ad-4e09-b55c-f9e2756f66cd'::uuid, 54.00696, 15.98751, 'Q161919'), -- Białogard, Polska
  ('88dca98d-6f82-4644-9284-b8b273f34e71'::uuid, 53.10000, 17.13330, 'Q855970'), -- Białośliwie, Polska
  ('ec5624fd-3154-4c5c-8472-b7d5c60a969b'::uuid, 53.13236, 23.16867, 'Q761'), -- Białystok, Polska
  ('dbdbb394-6eba-4624-8b93-951e418c347d'::uuid, 50.69075, 16.62300, 'Q857331'), -- Bielawa, Polska
  ('052d4483-7fef-4b7e-b1e4-17e754919040'::uuid, 49.82250, 19.04444, 'Q106583'), -- Bielsko-Biała, Polska
  ('231bd0f6-0e93-44ff-89db-3782ae5b66e5'::uuid, 50.55000, 22.73333, 'Q319445'), -- Biłgoraj, Polska
  ('aff6a2d6-09dc-494c-9333-d9028fc66ae1'::uuid, 50.78333, 18.96667, 'Q1483871'), -- Blachownia, Polska
  ('0fa6b194-9ece-48f5-92e0-e1aee282e9fe'::uuid, 49.96889, 20.43028, 'Q815903'), -- Bochnia, Polska
  ('cc6bbb39-0fe8-48c3-84e9-819c26e01e28'::uuid, 4.60971, -74.08175, 'Q2841'), -- Bogota, Kolumbia
  ('6344dc36-b601-40f8-82b9-b0c86e13ebdc'::uuid, 44.49389, 11.34278, 'Q1891'), -- Bolonia, Włochy
  ('553f2f12-5e57-42c7-b883-c7e882438bb7'::uuid, 54.38194, 19.82361, 'Q160814'), -- Braniewo, Polska
  ('85c0a320-4501-4d88-8eef-f6e79b64fbf7'::uuid, 48.15170, 17.10931, 'Q1780'), -- Bratysława, Słowacja
  ('b92a1854-9e1e-4a92-ba10-deb7cdd96d73'::uuid, 49.19528, 16.60833, 'Q14960'), -- Brno, Czechy
  ('53a8fb8e-f4c8-4818-8993-e8f3e3403716'::uuid, 53.25803, 19.40542, 'Q690030'), -- Brodnica, Polska
  ('9485c55a-ef73-45d2-a775-ac64a53d666a'::uuid, 50.84667, 4.35167, 'Q239'), -- Bruksela, Belgia
  ('7b91b23f-7b44-4851-886b-264b94c31b26'::uuid, 50.86667, 17.46667, 'Q214640'), -- Brzeg, Polska
  ('72c862d0-5e7a-4364-a7ff-fea7886287b2'::uuid, 49.98190, 19.14730, 'Q916514'), -- Brzeszcze, Polska
  ('493b82dd-276c-46bc-86ae-284a10ce59c9'::uuid, 51.80000, 19.75000, 'Q324917'), -- Brzeziny, Polska
  ('8a11750c-387d-4676-8fad-8710745495fd'::uuid, 47.49833, 19.04083, 'Q1781'), -- Budapeszt, Węgry
  ('eb77cfe5-02cc-4874-9557-82f9fcbaf5f1'::uuid, -34.59972, -58.38194, 'Q1486'), -- Buenos Aires, Argentyna
  ('c459a8f0-8e62-433e-8456-5af30f736d09'::uuid, 44.41336, 26.09778, 'Q19660'), -- Bukareszt, Rumunia
  ('c4a89850-5fe3-4ece-b52f-ba2b07c98175'::uuid, 42.50297, 27.47018, 'Q6509'), -- Burgas, Bułgaria
  ('8782a632-5957-41d3-bd64-ef1d067a1a59'::uuid, 53.11667, 18.00000, 'Q41252'), -- Bydgoszcz, Polska
  ('13d91786-93db-4075-bd91-2384635c9023'::uuid, 50.34700, 18.92300, 'Q102350'), -- Bytom, Polska
  ('58744ee3-a92d-4cc6-8869-0bd45850347a'::uuid, 34.13333, -118.65000, 'Q629088'), -- Calabasas, USA
  ('e36cd8d0-5364-4524-8892-6a1bec4914b6'::uuid, 3.44000, -76.51972, 'Q51103'), -- Cali, Kolumbia
  ('3d14962e-b789-4182-ad2e-5b89b4ee111d'::uuid, 43.55250, 7.02139, 'Q39984'), -- Cannes, Francja
  ('33335c0f-7a41-4554-9dbe-86bc0b67e662'::uuid, 51.48167, -3.17917, 'Q10690'), -- Cardiff, Walia
  ('8d8082d0-4df0-4dd0-8ed0-5b28a7b10c42'::uuid, 52.87944, 14.20250, 'Q954143'), -- Cedynia, Polska
  ('3e12564d-c1ab-43d2-9d1a-a058a360fa54'::uuid, 49.99250, 36.23111, 'Q42308'), -- Charków, Ukraina
  ('70f90838-d1a5-43da-bbf9-f054ad4acec9'::uuid, 51.13333, 23.48333, 'Q234184'), -- Chełm, woj. lubelskie, Polska
  ('98a90780-3baf-4518-bee4-c11ccb13fd14'::uuid, 53.34917, 18.42605, 'Q161962'), -- Chełmno, Polska
  ('d9bbfde4-37b5-408f-8c90-6e9ba80bcd8c'::uuid, 41.88194, -87.62778, 'Q1297'), -- Chicago, USA
  ('cd46592b-c701-47a2-931f-cced22e23633'::uuid, 51.76081, 14.33186, 'Q3214'), -- Chociebuż, Niemcy
  ('4301c7d8-3b27-40fd-ac5c-bcbb60ed28af'::uuid, 53.69554, 17.55701, 'Q740241'), -- Chojnice, Polska
  ('2d7c6b63-90a4-4179-a20d-7e8a17394696'::uuid, 50.30000, 18.95000, 'Q104302'), -- Chorzów, Polska
  ('7ba8b5a6-f2c7-4029-a902-1b86fadba755'::uuid, 50.13333, 19.40000, 'Q93323'), -- Chrzanów, Polska
  ('5ac1d0b9-780b-4a08-b1d5-883a5eb7dd54'::uuid, 52.88333, 20.61667, 'Q745051'), -- Ciechanów, Polska
  ('e7da486c-ddd8-464c-ba22-c0407d0b7b48'::uuid, 49.75000, 18.63333, 'Q321197'), -- Cieszyn, Polska
  ('0b176c7a-3cbc-46c0-a68e-6ca412d29278'::uuid, 52.90000, 16.56667, 'Q51438'), -- Czarnków, Polska
  ('84f19286-0cb2-4628-8c31-24f42f267981'::uuid, 49.44028, 19.85333, 'Q2368603'), -- Czarny Dunajec, Polska
  ('bef1e071-0642-4cdc-9a45-f22213befd72'::uuid, 49.91333, 19.00472, 'Q263684'), -- Czechowice-Dziedzice, Polska
  ('2ddb3fb1-9ef6-4781-97e8-19ca54cd6662'::uuid, 50.80964, 19.12217, 'Q103217'), -- Częstochowa, Polska
  ('0c1e7e7a-d53e-4709-bcf0-a4f605e3c031'::uuid, 53.66722, 17.35861, 'Q640469'), -- Człuchów, Polska
  ('71a1e6c9-038a-4e6c-a486-1ebeac4a6a02'::uuid, 36.35000, 127.38500, 'Q20921'), -- Daejeon, Korea Południowa
  ('46af1d8e-ea2e-4bc4-ad5e-93e5e246a409'::uuid, 47.53000, 21.63917, 'Q79880'), -- Debreczyn, Węgry
  ('3def85ed-bc20-45ad-a687-c5dee86f446d'::uuid, 35.06299, 33.95851, 'Q777760'), -- Derinia, Cypr
  ('a3736004-3cec-4a4f-96b1-e297175d6b27'::uuid, 50.05146, 21.41141, 'Q947404'), -- Dębica, Polska
  ('f4f15684-2074-4c11-8642-ffe5109411ad'::uuid, 25.28611, 51.52944, 'Q3861'), -- Doha, Katar
  ('99f4d645-39fa-4821-b9eb-e15f8542a62c'::uuid, 51.51389, 7.46528, 'Q1295'), -- Dortmund, Niemcy
  ('bf1b8bd7-9a08-4381-aac4-388f76d5f588'::uuid, 59.74536, 10.20597, 'Q26525'), -- Drammen, Norwegia
  ('c96c0837-aa85-494e-bacc-8a2bb6c85703'::uuid, 52.73775, 19.98928, 'Q1006081'), -- Drobin, Polska
  ('ced75d0c-0c92-45cb-bf34-dc3d5e9dfaea'::uuid, 53.34972, -6.26028, 'Q1761'), -- Dublin, Irlandia
  ('016c740a-ab10-494d-846f-de79438c39c2'::uuid, 53.92333, 19.35139, 'Q551422'), -- Dzierzgoń, Polska
  ('efc041f1-641c-4731-ae8e-e91d935d7044'::uuid, 50.72806, 16.65111, 'Q778251'), -- Dzierżoniów, Polska
  ('dde20c93-0a44-474b-89f8-39d00f60316c'::uuid, 51.43444, 5.48417, 'Q9832'), -- Eindhoven, Holandia
  ('3d6bbc4a-63d6-44b0-8acb-2320bbf8bdc5'::uuid, 54.15222, 19.40889, 'Q104712'), -- Elbląg, Polska
  ('6bc373ea-f6e0-4365-be11-2591fc14ae25'::uuid, 53.82278, 22.35278, 'Q61480'), -- Ełk, Polska
  ('6080076c-69d5-4246-8edf-3e17d8a5c7a6'::uuid, 40.18139, 44.51444, 'Q1953'), -- Erywań, Armenia
  ('f10c60c4-b53a-4a34-b77d-48fa357d94bf'::uuid, 50.66046, 18.36010, 'Q281858'), -- Fosowskie, Polska
  ('7213ff56-1ce6-4485-9aa2-f87ddff54d69'::uuid, 50.11056, 8.68222, 'Q1794'), -- Frankfurt, Niemcy
  ('4da896e1-957c-481d-9230-a56015e1e42e'::uuid, 54.34829, 18.65402, 'Q1792'), -- Gdańsk, Polska
  ('6840de95-72a6-41fc-99f1-b3064b293b93'::uuid, 54.51750, 18.54000, 'Q385'), -- Gdynia, Polska
  ('49d347d8-261b-4a84-8673-f67a6a2e66c8'::uuid, 51.51028, 7.09417, 'Q2765'), -- Gelsenkirchen, Niemcy
  ('e52f5cb1-08eb-4131-9c91-ddf4154daacc'::uuid, 29.98700, 31.21180, 'Q81788'), -- Giza, Egipt
  ('b98bdc90-fb98-4b80-8da1-c3d642a94667'::uuid, 54.04000, 21.75889, 'Q841356'), -- Giżycko, Polska
  ('68bae209-3b9f-45fa-b05a-f01b71cc201c'::uuid, 55.86111, -4.25000, 'Q4093'), -- Glasgow, Szkocja
  ('fd632b7c-9c42-47b9-bfa3-9f7705c2b194'::uuid, 50.29417, 18.66583, 'Q105084'), -- Gliwice, Polska
  ('cc7ee75a-4b5e-49cc-bdd2-3bfed919a3f3'::uuid, 50.31306, 17.37417, 'Q678425'), -- Głuchołazy, Polska
  ('12a7da65-e457-4068-82f4-e3c9cf817e21'::uuid, 52.53333, 17.60000, 'Q51432'), -- Gniezno, Polska
  ('89381321-4193-4938-8063-108aadf3e754'::uuid, -16.68056, -49.25639, 'Q83189'), -- Goiania, Brazylia
  ('69bfcd88-5316-4d53-b6b7-da9223e40367'::uuid, 53.56392, 14.82854, 'Q329597'), -- Goleniów, Polska
  ('507eea91-3c88-4238-91b1-0be9d6700823'::uuid, 49.96667, 19.96667, 'Q5580800'), -- Golkowice, Polska
  ('bfd158da-f686-49fa-8c7c-4eaa65097d74'::uuid, 54.30631, 22.30362, 'Q947414'), -- Gołdap, Polska
  ('5d76352a-2732-4a6d-8091-d6a6dfd22796'::uuid, 52.73333, 15.25000, 'Q104731'), -- Gorzów Wielkopolski, Polska
  ('5ca43273-d8b0-49ad-9676-8f4100aef940'::uuid, 51.87917, 17.01250, 'Q422286'), -- Gostyń, Polska
  ('e0358d58-a1da-4d2d-88bd-65de8c08759c'::uuid, 51.66806, 16.53944, 'Q746395'), -- Góra, Polska
  ('88b3d1cc-19f6-4446-9491-3c0361c179ce'::uuid, 51.65444, 15.10806, 'Q5590630'), -- Grabik, Polska
  ('c579ef38-05e4-4679-a8a2-9e6a1a552adc'::uuid, 53.65000, 22.45000, 'Q336204'), -- Grajewo, Polska
  ('0fa361a2-8dc5-417b-9c33-6b901481c7b8'::uuid, 52.03833, 18.05972, 'Q1010345'), -- Grodziec, Polska
  ('78254743-60b1-486f-9224-1b760b2f2e3b'::uuid, 52.23333, 16.36667, 'Q52829'), -- Grodzisk Wielkopolski, Polska
  ('7710f9d3-ed68-4334-9177-f28b26587688'::uuid, 51.86556, 20.86750, 'Q391461'), -- Grójec, Polska
  ('325d9744-0c30-457a-abb3-a9fa345451f2'::uuid, 49.62444, 20.94833, 'Q990669'), -- Grybów, Polska
  ('1db953fd-80dc-4128-ada3-b00ffaeed606'::uuid, 53.91667, 15.20000, 'Q167744'), -- Gryfice, Polska
  ('f4ac8bf7-b68b-4cbe-934c-5bb5f5f17e2c'::uuid, 20.67639, -103.34222, 'Q9022'), -- Guadalajara, Meksyk
  ('e852446f-8ba6-46db-8193-2957b555bf14'::uuid, 41.44500, -8.29083, 'Q170903'), -- Guimaraes, Portugalia
  ('07fdbd45-1b26-41fa-b166-dcdf769e798f'::uuid, 14.64167, -90.51333, 'Q1555'), -- Gwatemala, Gwatemala
  ('1fa15514-1c0a-4f84-94c0-e4dd82ebd184'::uuid, 35.90500, 14.49389, 'Q632097'), -- Gzira, Malta
  ('4127f8fa-c9cc-4550-b142-64511b006f80'::uuid, 32.81917, 34.99917, 'Q41621'), -- Hajfa, Izrael
  ('5356ac3a-bd7b-4cef-bb47-62b4e509d873'::uuid, 51.48278, 11.96972, 'Q2814'), -- Halle, Niemcy
  ('0799ec8f-7d68-4953-b041-23bafc9091b8'::uuid, 53.55000, 10.00000, 'Q1055'), -- Hamburg, Niemcy
  ('e8309ff3-0e31-4401-9d7a-485c8725fe76'::uuid, 52.37444, 9.73861, 'Q1715'), -- Hanower, Niemcy
  ('8e574ff0-6824-4270-a329-aace6292f1cb'::uuid, 60.17083, 24.93750, 'Q1757'), -- Helsinki, Finlandia
  ('dae25eb0-4cf1-439f-9bf5-f577fbab08a0'::uuid, 40.27833, -76.65111, 'Q868666'), -- Hershey, USA
  ('296a419d-db1f-4058-baad-ab734969e457'::uuid, 22.27833, 114.15861, 'Q8646'), -- Hongkong, Hongkong
  ('006a9322-0eb5-4f0e-803b-ae00af145aec'::uuid, 50.80000, 23.91667, 'Q924103'), -- Hrubieszów, Polska
  ('40840a71-e473-469d-9f4b-779f83c23e3b'::uuid, 53.59639, 19.56556, 'Q8194'), -- Iława, Polska
  ('92196725-659a-4857-9c0c-ec7b104b5c02'::uuid, 52.79583, 18.26111, 'Q378821'), -- Inowrocław, Polska
  ('76108980-53f6-409b-b76c-10a70679d61a'::uuid, 38.41273, 27.13838, 'Q35997'), -- Izmir, Turcja
  ('b021a909-a4c7-4a2b-9574-ab1b061fa993'::uuid, 63.66667, 22.70000, 'Q1679567'), -- Jakobstad, Finlandia
  ('47f72860-f6c6-4d92-af40-3aff897eedb3'::uuid, 50.01623, 22.67776, 'Q721928'), -- Jarosław, Polska
  ('08d70d89-547a-4849-b91a-2b4d3b50ba3c'::uuid, 49.73333, 21.46667, 'Q848983'), -- Jasło, Polska
  ('8d43c1f4-9a9a-446a-931b-802e841bc0f3'::uuid, 49.95000, 18.58333, 'Q107106'), -- Jastrzębie-Zdrój, Polska
  ('dbb65ed2-e2dc-4101-bc35-134690ef4f6b'::uuid, 51.21670, 22.93330, 'Q2456369'), -- Jaszczów, Polska
  ('3068dca1-557e-450f-ac34-1127b836aa00'::uuid, 50.20000, 19.27500, 'Q158006'), -- Jaworzno, Polska
  ('17ecc342-35d9-4da1-be1e-77476f2bf052'::uuid, 35.82389, 127.14750, 'Q42140'), -- Jeonju, Korea Południowa
  ('d00bf345-86da-44e5-9eff-437f288cd128'::uuid, 36.70000, -6.11667, 'Q12303'), -- Jerez de la Frontera, Hiszpania
  ('834849f2-9b90-4e65-9a42-13a654f8a089'::uuid, 31.77668, 35.23416, 'Q1218'), -- Jerozolima, Izrael
  ('f43357e9-f8d0-4d9c-aef9-ddd01ccd735e'::uuid, -26.20436, 28.04164, 'Q34647'), -- Johannesburg, Republika Południowej Afryki
  ('1d6109bc-271f-4150-96ea-5f9c0405febd'::uuid, 36.53500, -6.29750, 'Q15682'), -- Kadyks, Hiszpania
  ('1c3cc914-7655-49b0-bc82-d7866f0385b3'::uuid, 30.04444, 31.23583, 'Q85'), -- Kair, Egipt
  ('0a3398eb-ff63-4678-9c50-8d530857a6fb'::uuid, 49.44472, 7.76889, 'Q3758'), -- Kaiserslautern, Niemcy
  ('c502cea6-5c26-4ab8-bbff-24dd9beac7d0'::uuid, 51.75700, 18.08300, 'Q52842'), -- Kalisz, Polska
  ('1da7c127-d9c6-43f3-984b-599f5d429948'::uuid, 22.56750, 88.37000, 'Q1348'), -- Kalkuta, Indie
  ('e68e7c8e-3962-4c91-8e7d-e0cbfe28f4ba'::uuid, 50.78333, 16.03333, 'Q219110'), -- Kamienna Góra, Polska
  ('ab7cc0b9-c2f1-4dfe-8873-ecd9ebbe53cb'::uuid, 53.97000, 14.77250, 'Q161887'), -- Kamień Pomorski, Polska
  ('ca35b911-1780-4584-8802-5ce970b1d254'::uuid, 51.20000, 19.50000, 'Q991887'), -- Kamieńsk, Polska
  ('a555a8ce-b4ee-4e97-9fb2-5d2e35c18d74'::uuid, -33.92528, 18.42389, 'Q5465'), -- Kapsztad, Republika Południowej Afryki
  ('c2c63715-b2df-4647-9ab4-e1e79f326462'::uuid, 37.60194, -0.98417, 'Q162615'), -- Kartagena, Hiszpania
  ('27bd41d3-a76a-4145-af33-4e3a5d7f038f'::uuid, 54.33424, 18.19735, 'Q640355'), -- Kartuzy, Polska
  ('a5e424c7-b88a-4639-922f-5134fb477a3a'::uuid, 50.25000, 19.00000, 'Q588'), -- Katowice, Polska
  ('8daf0725-44b8-4652-914b-a9f4e779a820'::uuid, 55.79083, 49.11444, 'Q900'), -- Kazań, Rosja
  ('129aeb66-59e0-4c09-8cdb-9914a8e73b08'::uuid, 50.33333, 18.20000, 'Q605483'), -- Kędzierzyn-Koźle, Polska
  ('b6164bda-e00f-4eab-b7bc-13c73eeaa1e2'::uuid, 54.07667, 21.37528, 'Q319397'), -- Kętrzyn, Polska
  ('21532e38-6cb0-49d0-94b1-0dc73ae75ac1'::uuid, 50.87250, 20.63194, 'Q102317'), -- Kielce, Polska
  ('16619363-6ef4-41de-a839-ddc7aa01f089'::uuid, 50.45000, 30.52361, 'Q1899'), -- Kijów, Ukraina
  ('2eed9f7d-9965-46d6-a8d8-4d44f41527c8'::uuid, 47.02278, 28.83528, 'Q21197'), -- Kiszyniów, Mołdawia
  ('6bd0a339-eaec-40d4-8032-c256d6772c45'::uuid, 46.61667, 14.30000, 'Q41753'), -- Klagenfurt, Austria
  ('8a4faa28-6341-4975-8cca-6c467058c0a1'::uuid, 50.98333, 18.21667, 'Q79322'), -- Kluczbork, Polska
  ('c990c85c-7f6b-433a-b397-93ec06983d09'::uuid, 50.43861, 16.65500, 'Q284604'), -- Kłodzko, Polska
  ('dffa4ccc-4b50-422d-953b-37ee73f8878b'::uuid, 50.21667, 18.68333, 'Q276860'), -- Knurów, Polska
  ('d87b57a3-a04c-400e-b8fb-89fc37b6f0c2'::uuid, 50.25000, 21.76667, 'Q991797'), -- Kolbuszowa, Polska
  ('aee7f585-e551-45e1-b058-e10dc9c58974'::uuid, 53.41056, 21.93389, 'Q1614791'), -- Kolno, Polska
  ('43e5a2b9-d00f-4b1e-98c0-b4486ade1e1e'::uuid, 52.20000, 18.63333, 'Q52853'), -- Koło, Polska
  ('3876a9bd-e61e-4955-9a25-22e79b6aaabd'::uuid, 52.22750, 18.26139, 'Q52845'), -- Konin, Polska
  ('17a314bc-e415-4aa0-a669-8ce4d26acea0'::uuid, 55.67611, 12.56889, 'Q1748'), -- Kopenhaga, Dania
  ('46ecd44b-24c9-4f9d-8bd0-8cbd4526c2af'::uuid, 52.58833, 14.66667, 'Q156837'), -- Kostrzyn nad Odrą, Polska
  ('899958c2-bb7e-4b49-b0fd-503dfac52fc2'::uuid, 54.19028, 16.18167, 'Q62868'), -- Koszalin, Polska
  ('eb065425-d244-4504-92cd-ef1d1bbfbe4b'::uuid, 52.08333, 16.65000, 'Q52889'), -- Kościan, Polska
  ('a599afb6-a5d1-40f5-899a-a233b54665fe'::uuid, 54.12194, 17.98111, 'Q935784'), -- Kościerzyna, Polska
  ('52ec1833-bbc5-4aba-8562-40013fbe584d'::uuid, 51.21667, 24.71667, 'Q156704'), -- Kowel, Ukraina
  ('b464a128-5c24-43c7-965a-dffdda49a96d'::uuid, 54.90000, 23.93333, 'Q4115712'), -- Kowno, Litwa
  ('fdf2177c-752f-495d-961e-1340b0119037'::uuid, 51.58556, 21.55111, 'Q990651'), -- Kozienice, Polska
  ('3608d05e-0fa9-416f-b88a-a33f6e894f84'::uuid, 51.75000, 15.60000, 'Q142101'), -- Kożuchów, Polska
  ('7323700a-4f0b-4b66-9565-2ad2603c274f'::uuid, 50.06139, 19.93722, 'Q31487'), -- Kraków, Polska
  ('a7337a69-882c-4b0a-bc61-61b7374585d4'::uuid, 50.92139, 22.22083, 'Q983723'), -- Kraśnik, Polska
  ('92f56f69-4165-4961-badf-19339d55585e'::uuid, 49.69370, 21.76517, 'Q826068'), -- Krosno, Polska
  ('7021abe1-55b3-456e-ba3f-73d097c65fab'::uuid, 52.05417, 15.10000, 'Q148947'), -- Krosno Odrzańskie, Polska
  ('61f5854f-0a1b-4612-b251-4c02510ad0e4'::uuid, 47.58333, 12.16667, 'Q486341'), -- Kufstein, Austria
  ('0cfbd850-9345-49fd-850b-83f8a9320d21'::uuid, 62.89250, 27.67833, 'Q162279'), -- Kuopio, Finlandia
  ('7a386d99-8763-42a6-b50c-a9d6095bac88'::uuid, -25.42972, -49.27194, 'Q4361'), -- Kurytyba, Brazylia
  ('8615057d-7748-4e7f-93a6-c99dce219a42'::uuid, 52.23333, 19.36667, 'Q202160'), -- Kutno, Polska
  ('69ad6510-c0b0-4f24-89e9-d8486faf8fdb'::uuid, 29.37500, 47.98000, 'Q35178'), -- Kuwejt, Kuwejt
  ('7fa7cc30-a7e6-4988-9b2b-5627cd406c9f'::uuid, -16.49583, -68.13333, 'Q1491'), -- La Paz, Boliwia
  ('184f6f56-bd22-40ed-a73c-975b88684eec'::uuid, 34.91667, 33.63333, 'Q171882'), -- Larnaka, Cypr
  ('666d0d92-07c5-4ac9-b22f-19a045c42e44'::uuid, 51.21006, 16.16190, 'Q106274'), -- Legnica, Polska
  ('90f2742b-8df4-4193-aad4-80e3069e531f'::uuid, 50.43139, 2.83250, 'Q165271'), -- Lens, Francja
  ('a0279fb5-5728-44a4-be52-67de86408c05'::uuid, 54.55000, 17.75000, 'Q497148'), -- Lębork, Polska
  ('1423e122-a563-44d4-ae62-492f73d4d4cd'::uuid, 50.63972, 5.57056, 'Q3992'), -- Liege, Belgia
  ('aaac54fa-e3f2-49b2-87ef-a9daa8a6688c'::uuid, -12.06000, -77.03750, 'Q2868'), -- Lima, Peru
  ('14a1343c-6b0e-4943-98fb-4572f2c08153'::uuid, 34.67500, 33.04417, 'Q185632'), -- Limassol, Cypr
  ('1b8fe862-864e-4a02-9bfa-6f3bacce5d63'::uuid, 51.34063, 12.37473, 'Q2079'), -- Lipsk, Niemcy
  ('591af8dc-1861-47e7-be14-3c0fdba52a49'::uuid, 38.70804, -9.13902, 'Q597'), -- Lizbona, Portugalia
  ('b7c4649f-31fb-4e21-b366-d7b67faf3ca8'::uuid, 51.50722, -0.12750, 'Q84'), -- Londyn, Anglia
  ('73a369f7-fd5a-4bec-b5a6-16f39c6ae6d5'::uuid, 49.11444, 6.13528, 'Q22259'), -- Longeville-les-Metz, Francja
  ('26c8292d-9151-47db-9cc1-2bddb3029148'::uuid, 34.05223, -118.24368, 'Q65'), -- Los Angeles, USA
  ('b17294df-25f3-4145-9246-311192111059'::uuid, 37.14399, -8.02345, 'Q586722'), -- Loule, Portugalia
  ('30d8e0ef-5e25-45dd-8b6f-73119e6ba9a8'::uuid, 46.53333, 6.63333, 'Q807'), -- Lozanna, Szwajcaria
  ('e7142115-447f-4ff4-9dae-389fefa4e122'::uuid, 51.40000, 16.20000, 'Q237512'), -- Lubin, Polska
  ('7f861fe8-602d-420c-b712-a9cd1f3841c4'::uuid, 46.05139, 14.50611, 'Q437'), -- Lublana, Słowenia
  ('fbe73393-0868-4f51-aae7-adaf59ad8d89'::uuid, 51.25000, 22.56667, 'Q37333'), -- Lublin, Polska
  ('6c7acd1b-5ff3-4fcc-9b11-c33a96e5ff46'::uuid, 50.66897, 18.68440, 'Q985238'), -- Lubliniec, Polska
  ('192c2bda-c3e0-45d3-b19b-de8ad6165241'::uuid, 49.61139, 6.13000, 'Q1842'), -- Luksemburg, Luksemburg
  ('2d7f26b3-d1af-41fe-8607-9b6fba1d753b'::uuid, 49.84195, 24.03159, 'Q36036'), -- Lwów, Ukraina
  ('27b23ff2-1b30-4c15-ae56-82ea629e44ed'::uuid, 50.06871, 22.22912, 'Q345331'), -- Łańcut, Polska
  ('b64d3b29-b67b-428b-98ab-f5dc69834bbb'::uuid, 52.99167, 22.88333, 'Q345243'), -- Łapy, Polska
  ('880d39e5-f3a3-4418-832f-fccf103c3ada'::uuid, 52.05833, 19.20000, 'Q325727'), -- Łęczyca, Polska
  ('bcd5a2c7-cac3-4b98-8151-d1ba6133354a'::uuid, 49.98330, 20.85000, 'Q5363025'), -- Łętowice, Polska
  ('ea6fa206-cd05-4fc8-8e05-9a709159d41e'::uuid, 52.10000, 19.93333, 'Q109992'), -- Łowicz, Polska
  ('463d81ef-3753-42f8-9d4f-59f33c0cdc1b'::uuid, 51.75000, 19.46667, 'Q580'), -- Łódź, Polska
  ('6b843cf0-f7b2-470b-a2ed-6ed0ee6f7f5c'::uuid, 51.91667, 22.38333, 'Q384244'), -- Łuków, Polska
  ('cf271b96-dd1e-4525-bbec-fc0d4e685d5b'::uuid, 49.73056, 19.68083, 'Q1280822'), -- Maków Podhalański, Polska
  ('5bb7aa4e-b50b-44bf-8b4f-7b5c909011b6'::uuid, 36.71667, -4.41667, 'Q8851'), -- Malaga, Hiszpania
  ('b98be16b-373e-415b-8dad-e077e31bef18'::uuid, 54.02846, 19.04435, 'Q146820'), -- Malbork, Polska
  ('d095006c-7caf-4982-845f-03796cec3173'::uuid, 55.58333, 13.00000, 'Q2211'), -- Malmo, Szwecja
  ('f3417a33-9182-45e3-adbf-87a3dc36968c'::uuid, 53.47944, -2.24528, 'Q18125'), -- Manchester, Anglia
  ('031686da-7d26-4b2b-90f6-58122ff6b3b2'::uuid, 51.73333, 18.30000, 'Q6757045'), -- Marchwacz, Polska
  ('52a9124d-0a82-45c2-8f7a-66ce99d655bd'::uuid, 46.55000, 15.63333, 'Q1010'), -- Maribor, Słowenia
  ('0641ebdb-3270-4cf3-8d17-e4540a763075'::uuid, 31.62947, -7.98108, 'Q101625'), -- Marrakesz, Maroko
  ('f1cc252b-0bbc-4eda-85f1-78c7577dcf86'::uuid, 43.29667, 5.37639, 'Q23482'), -- Marsylia, Francja
  ('771748fa-c868-4cbc-9b2b-342902a7ac7e'::uuid, -32.88972, -68.84444, 'Q44237'), -- Mendoza, Argentyna
  ('01d96b63-1b4c-403c-9355-e9c6cc345f29'::uuid, 50.28333, 21.43333, 'Q658861'), -- Mielec, Polska
  ('97d873ef-0330-4b1e-8fb3-07d56f544566'::uuid, 52.78730, 14.49346, 'Q988644'), -- Mieszkowice, Polska
  ('b1283155-f2e9-40ae-b726-026bab692ff1'::uuid, 51.98333, 22.80000, 'Q34267'), -- Międzyrzec Podlaski, Polska
  ('8e6d4518-82b0-4cbc-85f1-27345084e8c0'::uuid, 52.44722, 15.57833, 'Q639241'), -- Międzyrzecz, Polska
  ('ea870921-6fd5-41e2-9fd3-2af8734d5fde'::uuid, 53.90225, 27.56184, 'Q2280'), -- Mińsk, Białoruś
  ('2ee48f52-b615-4582-b050-559a94781e6d'::uuid, 48.13750, 11.57500, 'Q1726'), -- Monachium, Niemcy
  ('221bd28f-adf3-4ea6-baa5-09d6bc2d5aa8'::uuid, 25.68444, -100.31806, 'Q81033'), -- Monterrey, Meksyk
  ('f7fb1b64-80f7-4162-bc19-b2df631c16df'::uuid, -34.90592, -56.19131, 'Q1335'), -- Montevideo, Urugwaj
  ('01eb1594-f99e-4091-829f-49c3e2597d4b'::uuid, 45.50334, -73.58684, 'Q340'), -- Montreal, Kanada
  ('a003a262-45c6-49c6-bd7d-ae202b40b0e5'::uuid, 55.75056, 37.61750, 'Q649'), -- Moskwa, Rosja
  ('a86da511-359f-4317-8c01-9516d1f1a775'::uuid, 37.98333, -1.13028, 'Q12225'), -- Murcja, Hiszpania
  ('bf15f841-e3ca-416f-b957-55515d8e5aa2'::uuid, 51.58330, 20.35000, 'Q6948675'), -- Mysiakowiec, Polska
  ('53212057-ca94-457b-9ad4-eb178d602f92'::uuid, 50.21194, 19.14778, 'Q161595'), -- Mysłowice, Polska
  ('899b6a77-2f71-4ad2-8edb-9e0654209ba9'::uuid, 35.18139, 136.90639, 'Q11751'), -- Nagoja, Japonia
  ('816367f6-1d1d-4049-8739-f5d65854222b'::uuid, 14.97361, 102.08306, 'Q633036'), -- Nakhon Ratchasima, Tajlandia
  ('dd719dca-9007-45b3-a21b-9eccc893e60b'::uuid, 40.83583, 14.24861, 'Q2634'), -- Neapol, Włochy
  ('57073117-7319-4e57-8f35-3ba913573ff4'::uuid, 41.67500, -72.78722, 'Q49172'), -- New Britain, USA
  ('99a0ec72-e68b-4761-a72b-5043a57bd1f2'::uuid, 43.70194, 7.26833, 'Q33959'), -- Nicea, Francja
  ('225bab24-47c2-469c-8413-905b250e54fb'::uuid, 50.71583, 16.83500, 'Q389412'), -- Niemcza, Polska
  ('0cca74a8-c49e-488c-82bc-ebf31c6d5051'::uuid, 35.17250, 33.36500, 'Q3856'), -- Nikozja, Cypr
  ('be711158-20ec-493e-bd73-68d08c050a5c'::uuid, 49.45389, 11.07750, 'Q2090'), -- Norymberga, Niemcy
  ('282e0498-e83d-4544-89c4-1540525ed933'::uuid, 51.80333, 15.71694, 'Q157190'), -- Nowa Sól, Polska
  ('059baec3-a178-44ed-9024-400b25235281'::uuid, 49.62500, 20.69556, 'Q802'), -- Nowy Sącz, Polska
  ('46dd2f8d-2370-4cce-b438-4e68fc6ebb3d'::uuid, 49.47778, 20.03222, 'Q231593'), -- Nowy Targ, Polska
  ('2dd9e13c-5566-474e-b0e2-3715cc03cce2'::uuid, 50.47139, 17.33389, 'Q815721'), -- Nysa, Polska
  ('7901eb6e-af0d-4e5c-8c04-da14a8ba91bf'::uuid, 55.40000, 10.38333, 'Q25331'), -- Odense, Dania
  ('282a62a3-c299-4b7e-8fd6-14a24b074ae7'::uuid, 50.87500, 18.41667, 'Q717404'), -- Olesno, Polska
  ('a7ba64d4-41f0-4bf8-a395-64356c33cabb'::uuid, 50.27917, 19.55972, 'Q764943'), -- Olkusz, Polska
  ('6fcf611f-d7fc-42a5-b5d2-6f20d813ed05'::uuid, 53.78000, 20.49417, 'Q82765'), -- Olsztyn, Polska
  ('bc0de1c9-b412-41c4-9bbe-f460f9689b02'::uuid, 50.94389, 17.29250, 'Q924049'), -- Oława, Polska
  ('7fe9cfe7-7b1b-4392-a6fa-cf863a0bf234'::uuid, 49.59389, 17.25083, 'Q81137'), -- Ołomuniec, Czechy
  ('5a064aee-7982-4ace-bd4d-74ae4dc3414f'::uuid, 51.38333, 20.28333, 'Q994271'), -- Opoczno, Polska
  ('5ba03f42-a26c-422c-a2c3-093089cc007d'::uuid, 50.66667, 17.92417, 'Q92212'), -- Opole, Polska
  ('82337272-3f47-4e51-9dfb-72432d5dd3bd'::uuid, 50.11670, 18.51740, 'Q11799404'), -- Orzepowice, Polska
  ('d18fa16f-676b-4f09-875f-4dc93f21e262'::uuid, 45.56028, 18.67028, 'Q1640'), -- Osijek, Chorwacja
  ('2a9b7c5a-d478-4206-8770-1fccc99d4045'::uuid, 59.91333, 10.73889, 'Q585'), -- Oslo, Norwegia
  ('d1fc92d6-72b3-43f0-af9c-14b20d689a63'::uuid, 49.83556, 18.29250, 'Q8385'), -- Ostrawa, Czechy
  ('458eb366-e1ef-474c-b56c-bd1f613edfb1'::uuid, 53.08333, 21.56667, 'Q461287'), -- Ostrołęka, Polska
  ('952b8f3c-21da-48c4-8a34-aa3278b93bf6'::uuid, 50.93333, 21.40000, 'Q730929'), -- Ostrowiec Świętokrzyski, Polska
  ('62e7d08a-6bd9-4f93-aa63-3017eee5c67a'::uuid, 50.03806, 19.22139, 'Q7342'), -- Oświęcim, Polska
  ('10034b8e-598a-41c1-bf08-eb95fb9f97cf'::uuid, 52.11667, 21.26667, 'Q745059'), -- Otwock, Polska
  ('5a132ec5-9fa4-4ca9-94e8-01a758644d0e'::uuid, 50.67889, 18.21361, 'Q567827'), -- Ozimek, Polska
  ('249104a3-be9b-418a-b232-bee3306f442e'::uuid, 50.88798, 21.66658, 'Q1922317'), -- Ożarów, Polska
  ('ae331d1e-4086-4395-8153-2eacabca22fd'::uuid, 51.66417, 19.35000, 'Q158589'), -- Pabianice, Polska
  ('62827a87-db66-42c3-9fe3-394136fc7f93'::uuid, 34.77613, 32.42651, 'Q180918'), -- Pafos, Cypr
  ('caa31ae1-bbfe-4e40-b667-ed4dee54dff8'::uuid, 48.85667, 2.35222, 'Q90'), -- Paryż, Francja
  ('99d314ef-f037-43f5-aab4-6266b0b3c157'::uuid, 42.46428, 14.21419, 'Q2704'), -- Pescara, Włochy
  ('25c2d46d-58d0-4836-9d0d-49e21053e27d'::uuid, 59.95000, 30.31667, 'Q656'), -- Petersburg, Rosja
  ('de4d2867-8217-4b72-81f5-bada2802c93f'::uuid, 52.07474, 21.02709, 'Q741876'), -- Piaseczno, Polska
  ('0061ab8f-2dfb-4dbd-9756-baf5b8668d0f'::uuid, 50.38333, 18.95000, 'Q158488'), -- Piekary Śląskie, Polska
  ('08d46ea6-1049-4994-a92a-29f8ebd72384'::uuid, 51.40000, 19.68333, 'Q158004'), -- Piotrków Trybunalski, Polska
  ('5bde940b-12b5-4e30-960c-83facd203b3c'::uuid, 37.94300, 23.64694, 'Q58976'), -- Pireus, Grecja
  ('fe713a72-694c-4edb-b91f-31b9cf920625'::uuid, 53.62744, 21.81253, 'Q985005'), -- Pisz, Polska
  ('4ba944d2-dec2-4734-9980-9171ad09cd85'::uuid, 52.55000, 19.70000, 'Q104725'), -- Płock, Polska
  ('487f7f35-2dc9-4d02-8a9c-a214b77d0ac6'::uuid, 42.44139, 19.26278, 'Q23564'), -- Podgorica, Czarnogóra
  ('31df0a21-27d2-4ad5-8d66-faaf80af51f7'::uuid, 53.76667, 16.10000, 'Q772458'), -- Połczyn-Zdrój, Polska
  ('78244d22-da6c-4d89-9df6-576c4540ed7a'::uuid, 51.75833, 16.81667, 'Q1002670'), -- Poniec, Polska
  ('034ef4d4-e222-4d75-a097-395891d3a999'::uuid, 18.54694, -72.34028, 'Q34261'), -- Port-au-Prince, Haiti
  ('b161553d-974c-4709-9c92-fb74e3480f5f'::uuid, 41.15000, -8.61083, 'Q36433'), -- Porto, Portugalia
  ('3c14b550-8292-4a57-ba39-759caf7d3bbe'::uuid, 52.40833, 16.93361, 'Q268'), -- Poznań, Polska
  ('62d0cffd-e8f7-4d2b-b8c6-1052ee82d16c'::uuid, 50.08750, 14.42139, 'Q1085'), -- Praga, Czechy
  ('f03e04e3-f309-4f5e-85ff-7cf7ba15200f'::uuid, 52.16667, 20.80000, 'Q721937'), -- Pruszków, Polska
  ('f64b775f-3c49-4d85-b1fe-488669cdd66a'::uuid, 53.01667, 20.88333, 'Q672964'), -- Przasnysz, Polska
  ('f0482f7f-40b2-4d54-aba1-80308b22c31e'::uuid, 49.78345, 22.78424, 'Q208473'), -- Przemyśl, Polska
  ('59b748bf-0a81-4aef-9b66-9a3a65668cc2'::uuid, 49.98333, 18.95000, 'Q948304'), -- Pszczyna, Polska
  ('4ccc2e7e-bd33-4b7b-8b2f-94709aeba55b'::uuid, 19.05139, -98.21778, 'Q125293'), -- Puebla, Meksyk
  ('76551ce1-34d1-4d46-9143-86d1143bf0d4'::uuid, 35.18000, 129.07500, 'Q16520'), -- Pusan, Korea Południowa
  ('c15ebe5e-ff4e-4f93-881a-27d09e838f95'::uuid, 50.39806, 18.62750, 'Q1001326'), -- Pyskowice, Polska
  ('1e62ed22-7241-481e-b647-8217e5a74b48'::uuid, 20.58806, -100.38806, 'Q173121'), -- Queretaro, Meksyk
  ('6eb1fad3-ad13-4c68-b1bb-824610995bd2'::uuid, 52.77944, 20.11528, 'Q615367'), -- Raciąż, Polska
  ('27f09acb-2cc5-4d22-b86c-bfa47390a89a'::uuid, 50.09194, 18.21917, 'Q25302'), -- Racibórz, Polska
  ('ab757b47-5b47-4bf3-a9f0-48bf03141bde'::uuid, 51.41667, 21.15000, 'Q104740'), -- Radom, Polska
  ('fcbb6360-18a4-4d19-9263-610c4f3bc0bb'::uuid, 51.06667, 19.45000, 'Q158796'), -- Radomsko, Polska
  ('4075dcdf-d1b3-449b-acd4-9de4715154ce'::uuid, 49.95000, 22.81639, 'Q336217'), -- Radymno, Polska
  ('0f400506-997d-4f2a-8334-035f79633d1f'::uuid, 32.07001, 34.82354, 'Q192807'), -- Ramat Gan, Izrael
  ('f8d884b6-92ba-4b2d-b87d-570433d6c32e'::uuid, 49.01667, 12.08333, 'Q2978'), -- Ratyzbona, Niemcy
  ('41563714-2e82-4c37-bfb2-dd2e59eb0299'::uuid, 51.76667, 20.25000, 'Q149059'), -- Rawa Mazowiecka, Polska
  ('2509dac8-dcad-4b5e-9a6c-622c67c5605d'::uuid, 51.60917, 16.85750, 'Q52898'), -- Rawicz, Polska
  ('4eed7ad7-8557-4473-ab6b-f5f51fd67fe5'::uuid, -8.05389, -34.88083, 'Q48344'), -- Recife, Brazylia
  ('7c721b97-8d1d-4b02-a70d-6b2ef244fe46'::uuid, 44.70000, 10.63333, 'Q13360'), -- Reggio Emilia, Włochy
  ('62099029-5fc2-479a-bfc7-3b892d75e335'::uuid, 64.14750, -21.93500, 'Q1764'), -- Rejkiawik, Islandia
  ('9d7818f2-2d46-49d0-890b-331332ca9b7a'::uuid, 48.48333, 9.21667, 'Q3085'), -- Reutlingen, Niemcy
  ('5d832a19-5abc-4705-81c9-6b8dedf436cf'::uuid, -21.17763, -47.81010, 'Q188892'), -- Ribeirao Preto, Brazylia
  ('aa47ba7b-f6da-497b-9141-a21decd767a2'::uuid, 24.63833, 46.71500, 'Q3692'), -- Rijad, Arabia Saudyjska
  ('c5bb110b-5a57-44de-9e99-d9a1f8360904'::uuid, 45.33333, 14.43333, 'Q1647'), -- Rijeka, Chorwacja
  ('9ae0c0f3-30b6-461e-aaca-7eef1e73dec6'::uuid, -32.95750, -60.63944, 'Q52535'), -- Rosario, Argentyna
  ('b7f572c5-70d3-4e32-b4a5-4fe123ccc930'::uuid, 51.92000, 4.48000, 'Q34370'), -- Rotterdam, Holandia
  ('2b51a023-739d-4ce9-905d-ba3f3952b4e0'::uuid, 50.27006, 18.87424, 'Q108679'), -- Ruda Śląska, Polska
  ('6875bf1d-99cc-4ad8-b173-5bdd929dad30'::uuid, 50.08333, 18.50000, 'Q107094'), -- Rybnik, Polska
  ('1135c29e-e0c0-4949-8cb5-122c019af815'::uuid, 56.94750, 24.10694, 'Q1773'), -- Ryga, Łotwa
  ('242c240d-e505-44d1-a947-40ff08d88e7a'::uuid, 50.04111, 21.99889, 'Q598'), -- Rzeszów, Polska
  ('a0fe714a-c152-4196-99dc-d63f91de0667'::uuid, 41.89306, 12.48278, 'Q220'), -- Rzym, Włochy
  ('bd009bb9-3702-4313-b722-46a452edd949'::uuid, 48.93556, 2.35389, 'Q160506'), -- Saint-Denis, Francja
  ('276e6b54-396a-4a6d-a801-b4f5d4e8a1ca'::uuid, 45.43389, 4.38972, 'Q42716'), -- Saint-Etienne, Francja
  ('82e690e3-686d-4677-9b3e-f3d229855d66'::uuid, 53.48278, -2.29306, 'Q47952'), -- Salford, Anglia
  ('6fd7570a-9f78-4413-9afb-b10b3e94a879'::uuid, 40.64028, 22.93556, 'Q17151'), -- Saloniki, Grecja
  ('4159a3a5-01de-4aeb-9786-c0092b077e18'::uuid, 47.80000, 13.04500, 'Q34713'), -- Salzburg, Austria
  ('1c79bf67-622f-4d68-b3e1-b8e74349fcaa'::uuid, 36.46661, -6.20097, 'Q741765'), -- San Fernando, Hiszpania
  ('10f01966-98fd-4d12-a6fa-a344e70c07ac'::uuid, 37.77500, -122.41944, 'Q62'), -- San Francisco, USA
  ('68003e1e-fe54-400e-9179-5259fd5a0946'::uuid, 9.93274, -84.07961, 'Q3070'), -- San Jose, Kostaryka
  ('e251b5e0-e053-47c7-a52c-6504570d5ddf'::uuid, 50.68333, 21.75000, 'Q193177'), -- Sandomierz, Polska
  ('8157723a-b9a9-4b58-b374-9087e3338d9d'::uuid, -17.78917, -63.19750, 'Q170688'), -- Santa Cruz de la Sierra, Boliwia
  ('a8ed376f-b418-43f6-8214-e275ad8121b7'::uuid, 28.46667, -16.25000, 'Q14328'), -- Santa Cruz de Tenerife, Hiszpania
  ('e76c2fee-e5f8-41d3-9d18-e279b80ae1b3'::uuid, -23.55039, -46.63395, 'Q174'), -- Sao Paulo, Brazylia
  ('0f410ebc-ed08-453c-ac6a-67c91cd1bf80'::uuid, 47.60500, -122.33000, 'Q5083'), -- Seattle, USA
  ('eadf42a3-3e67-4fdb-b6ce-d8fdcedebe6a'::uuid, 43.97556, 12.47833, 'Q185412'), -- Serravalle, San Marino
  ('a2f6923b-4f5c-4b64-b49a-997bbd23ca2f'::uuid, 37.56000, 126.99000, 'Q8684'), -- Seul, Korea Południowa
  ('3e01b0a9-e059-47e7-9e88-a48bd628f759'::uuid, 37.38861, -5.99500, 'Q8717'), -- Sewilla, Hiszpania
  ('3e255809-138d-4b1b-a39f-b143cdf57cc2'::uuid, 53.45000, 17.53000, 'Q324888'), -- Sępólno Krajeńskie, Polska
  ('67bcea41-b9a9-47aa-9711-ccccef4de7ca'::uuid, 52.18333, 22.28333, 'Q319813'), -- Siedlce, Polska
  ('ad9cbf83-7fc6-42bf-84ac-35888b3138d3'::uuid, 51.20000, 18.90000, 'Q986148'), -- Siemkowice, Polska
  ('0fdb12b9-0966-4453-8d81-756d1f56e5c4'::uuid, 51.59583, 18.73000, 'Q745074'), -- Sieradz, Polska
  ('8d7c22b0-7771-4f31-8d41-6561b54e592f'::uuid, 51.11667, 20.88333, 'Q644002'), -- Skarżysko-Kamienna, Polska
  ('0cddc5ab-f0b9-4e21-80a4-d87529408c63'::uuid, 49.97528, 19.82750, 'Q301924'), -- Skawina, Polska
  ('555ac8c2-6915-4a49-b18e-7386447622db'::uuid, 41.99611, 21.43167, 'Q384'), -- Skopje, Macedonia Północna
  ('c41679cb-bdff-40a8-9e27-068dd68947f6'::uuid, 53.01667, 19.60000, 'Q984967'), -- Skrwilno, Polska
  ('75c43e10-2d8d-4d3f-9791-dfb7cbc0dd1b'::uuid, 51.50972, -0.59306, 'Q211907'), -- Slough, Anglia
  ('a299cb31-daca-491e-963a-fbcdb8be5538'::uuid, 52.30000, 17.86667, 'Q639224'), -- Słupca, Polska
  ('9caa0b00-dee3-4b6a-b3ac-f6e9b3ce7a56'::uuid, 54.46667, 17.03333, 'Q105048'), -- Słupsk, Polska
  ('2dc56cbd-be09-4d30-8417-a862b694870f'::uuid, 50.89861, 16.74444, 'Q992910'), -- Sobótka, Polska
  ('432090a8-9f22-4b42-8379-a1ec2e325dbc'::uuid, 52.22500, 20.23333, 'Q250485'), -- Sochaczew, Polska
  ('acf5925a-0ea7-46ff-a11b-fa137bc8ddd2'::uuid, 52.40000, 22.25000, 'Q1613105'), -- Sokołów Podlaski, Polska
  ('772f536c-42c4-45be-af66-503f5341550d'::uuid, 59.36667, 18.01667, 'Q109010'), -- Solna, Szwecja
  ('b8d764b5-88af-4967-8b16-d085e85866e0'::uuid, 53.01667, 19.30000, 'Q7560543'), -- Somsiory, Polska
  ('46c9db14-330c-44ed-a871-c7c438c7a4e6'::uuid, 54.44185, 18.54782, 'Q92689'), -- Sopot, Polska
  ('028dd882-3f04-4f63-9cef-e4dfffb7a5ce'::uuid, 50.30000, 19.16667, 'Q105060'), -- Sosnowiec, Polska
  ('14228690-4854-4bc6-ad53-696623d2bf6f'::uuid, 43.51000, 16.44000, 'Q1663'), -- Split, Chorwacja
  ('752e364b-c47b-4c7e-b960-527ddafa9c8c'::uuid, 50.58333, 22.05000, 'Q751140'), -- Stalowa Wola, Polska
  ('b7039e59-29f2-49ff-a741-269e885f7420'::uuid, 41.01000, 28.96028, 'Q406'), -- Stambuł, Turcja
  ('d7fcb8e2-4acc-48dc-bb28-a8c746f3e38f'::uuid, 50.20444, 18.51444, 'Q4745459'), -- Stanica, Polska
  ('d39433c9-72e0-4614-a0e7-3fcf79fe7574'::uuid, 50.43940, 21.97920, 'Q7600333'), -- Stany, Polska
  ('15499926-8e7f-4401-ac00-1ad2065382ac'::uuid, 42.42567, 25.63460, 'Q170415'), -- Stara Zagora, Bułgaria
  ('d6a03d72-680e-4f80-aa8d-bad5659b6c24'::uuid, 51.05000, 21.06667, 'Q751094'), -- Starachowice, Polska
  ('6601a25a-5682-4317-940f-b9e05e4ef7cb'::uuid, 53.33872, 15.04475, 'Q106268'), -- Stargard, Polska
  ('92302394-9668-4e1e-94f9-ca9f35bb69e3'::uuid, 53.96667, 18.53333, 'Q503146'), -- Starogard Gdański, Polska
  ('5507c546-9adf-40d0-b668-9a1fed45f5b2'::uuid, 50.78333, 17.06667, 'Q719954'), -- Strzelin, Polska
  ('dc66d85f-e8ef-41eb-9259-297f27915cd3'::uuid, 48.77750, 9.18000, 'Q1022'), -- Stuttgart, Niemcy
  ('5799a887-cc5c-44c5-8873-d83cebaad0f5'::uuid, 52.08333, 15.61667, 'Q457865'), -- Sulechów, Polska
  ('fddbf6a6-da4e-43d4-ae04-1a7936d01083'::uuid, 49.83778, 19.79556, 'Q1003272'), -- Sułkowice, Polska
  ('a79334e0-a071-4c7c-a889-5149469a3b67'::uuid, 54.10000, 22.93333, 'Q236083'), -- Suwałki, Polska
  ('c474e658-14f3-4c18-9370-15d075d38b0e'::uuid, 45.80000, 24.15000, 'Q83324'), -- Sybin, Rumunia
  ('fedb5b0b-8c8b-4796-840c-84e00b01fe69'::uuid, 51.31000, 17.72361, 'Q1001322'), -- Syców, Polska
  ('082a7b02-426e-4c45-8c63-ea3c6b0f132a'::uuid, 53.03028, 17.12056, 'Q995859'), -- Szamocin, Polska
  ('73c81ac9-38c4-483c-b913-1ca94593a82f'::uuid, 52.61194, 16.57778, 'Q51427'), -- Szamotuły, Polska
  ('06509d34-6d6a-4f46-8c35-9f74697363be'::uuid, 53.42472, 14.55528, 'Q393'), -- Szczecin, Polska
  ('d0e50501-22d4-4479-afb2-baf722b392d9'::uuid, 53.70778, 16.69917, 'Q848999'), -- Szczecinek, Polska
  ('e651171c-d252-42e4-a21c-b04e6483e1bc'::uuid, 51.56427, 15.53589, 'Q165066'), -- Szprotawa, Polska
  ('075ad270-3ec0-4253-9e1f-9c37bd8115c5'::uuid, 51.23333, 20.85000, 'Q974977'), -- Szydłowiec, Polska
  ('7d912bc1-8988-4c25-a880-3ba07d380e8c'::uuid, 51.41653, 16.42597, 'Q387095'), -- Ścinawa, Polska
  ('40ae4a55-5095-4f10-83b5-e5aab7207967'::uuid, 52.08861, 17.01500, 'Q387260'), -- Śrem, Polska
  ('381cb29b-cf6b-43d4-9fa9-a35f0ba97d62'::uuid, 49.93333, 19.95000, 'Q1280261'), -- Świątniki Górne, Polska
  ('e4fc592d-8275-4e6b-b3b2-b5af6d476c99'::uuid, 50.84378, 16.48859, 'Q387396'), -- Świdnica, Polska
  ('688c25a5-fe0f-4c16-9e68-ac53cc8495b5'::uuid, 51.23333, 22.70000, 'Q387387'), -- Świdnik, Polska
  ('6deab5b4-55e6-4fa8-8249-674c415612ad'::uuid, 53.40944, 18.44750, 'Q387502'), -- Świecie, Polska
  ('3cff03f7-6f79-4863-a916-192c978893eb'::uuid, 53.91028, 14.24694, 'Q41599'), -- Świnoujście, Polska
  ('d35abe4c-4659-47fb-819c-f0e9133085c7'::uuid, 35.89500, 14.41972, 'Q1042361'), -- Ta'Qali, Malta
  ('22d15c53-4329-4b5f-9317-183ea9e61e1e'::uuid, 59.43722, 24.74500, 'Q1770'), -- Tallinn, Estonia
  ('4593ff3f-1eea-4f4f-aaa1-f3145e7eaf4d'::uuid, 50.58333, 21.68333, 'Q28516'), -- Tarnobrzeg, Polska
  ('7e9d4b79-faed-4d4e-8aa4-933c38e6309b'::uuid, 50.44528, 18.86139, 'Q329833'), -- Tarnowskie Góry, Polska
  ('9ef8369e-e509-403a-9063-cd99d8aa20a3'::uuid, 50.01250, 20.98833, 'Q106281'), -- Tarnów, Polska
  ('48714622-c5bf-4a55-aa3c-bdbfca3ed897'::uuid, 41.72250, 44.79250, 'Q994'), -- Tbilisi, Gruzja
  ('ea412c60-440d-423c-a3e3-d3229d8795b2'::uuid, 54.09111, 18.78639, 'Q474697'), -- Tczew, Polska
  ('cc729a7d-dd8c-4da8-aac4-72d16577861e'::uuid, 35.68889, 51.38972, 'Q3616'), -- Teheran, Iran
  ('e8d7d40a-1aac-452b-8b47-53eb22f2784b'::uuid, 62.00981, -6.77135, 'Q10704'), -- Thorshavn, Wyspy Owcze
  ('ea8e77b5-0307-46e7-98c6-81fe2497fb21'::uuid, 41.32833, 19.81806, 'Q19689'), -- Tirana, Albania
  ('13356bf1-040e-41ff-94e6-98469d906d66'::uuid, 41.96667, 12.80000, 'Q159605'), -- Tivoli, Włochy
  ('cd4c26b1-91e0-44b5-a682-b0e903952cd3'::uuid, 35.68944, 139.69167, 'Q1490'), -- Tokio, Japonia
  ('51ce7cf2-ca55-4cd9-8314-a3d971882ffc'::uuid, 34.07028, 134.55494, 'Q207309'), -- Tokushima, Japonia
  ('cd4ed07e-46cc-4a0d-8f4d-f07a8891a0af'::uuid, 51.53139, 20.00889, 'Q157994'), -- Tomaszów Mazowiecki, Polska
  ('3da0b3bb-0d60-4c84-8ad7-09d437c42cff'::uuid, 43.67028, -79.38667, 'Q172'), -- Toronto, Kanada
  ('cba90795-e997-413f-8369-b8e0072d0d04'::uuid, 53.01667, 18.61667, 'Q47554'), -- Toruń, Polska
  ('2a423903-d524-4360-ab67-e11612a569f8'::uuid, 41.00500, 39.72250, 'Q45301'), -- Trabzon, Turcja
  ('73d6b0c4-fd44-4456-9cd2-d77ebcb89f90'::uuid, 48.29889, 4.07806, 'Q5489'), -- Troyes, Francja
  ('b47e3fba-b695-47a9-906d-57c7e0fd8dbb'::uuid, 50.86667, 18.83333, 'Q1983326'), -- Truskolasy, Polska
  ('e57b7d9e-654f-4b03-8a5a-6276888f222c'::uuid, 52.02111, 15.73611, 'Q1014572'), -- Trzebiechów, Polska
  ('f856ede1-e7f6-42c8-a94d-c3f97f5b34cf'::uuid, 36.80083, 10.18000, 'Q3572'), -- Tunis, Tunezja
  ('73c96c94-368c-4848-8585-6b32005c14d4'::uuid, 45.07917, 7.67611, 'Q495'), -- Turyn, Włochy
  ('20612e34-6ba9-4ee2-8723-e3887dbfdf59'::uuid, 50.12361, 18.98667, 'Q11977'), -- Tychy, Polska
  ('528b7ba7-01b5-4ee0-aa4b-94a5dd0c46ec'::uuid, 49.72139, 18.80194, 'Q1001297'), -- Ustroń, Polska
  ('6fc03c61-5f09-417e-906c-f9ffdcea519e'::uuid, 42.23583, -8.72667, 'Q8745'), -- Vigo, Hiszpania
  ('1cfca3c2-35af-4968-9c11-c4e5e9375672'::uuid, 37.20000, -7.41667, 'Q750578'), -- Vila Real de Santo António, Portugalia
  ('323a25ed-86ed-4477-8cc6-cc64983885ca'::uuid, 45.35000, 19.00333, 'Q5867'), -- Vukovar, Chorwacja
  ('566e840a-559b-4ab7-9af9-451235e83cc1'::uuid, 49.88333, 19.50000, 'Q212856'), -- Wadowice, Polska
  ('3f5e5e7e-205f-4b2d-9080-ae8b7322b6e9'::uuid, 52.76860, 18.59940, 'Q7961714'), -- Walentynowo, Polska
  ('0c163e2c-183c-42eb-84c8-9ecbfd6ea225'::uuid, 50.76667, 16.28333, 'Q110732'), -- Wałbrzych, Polska
  ('c9060ae2-085b-4a93-a328-494718b7914b'::uuid, 43.21138, 27.91108, 'Q6506'), -- Warna, Bułgaria
  ('2995ca84-21d0-493c-a328-cbbc23174903'::uuid, 5.51667, 5.75000, 'Q574593'), -- Warri, Nigeria
  ('07e90207-f4d0-4333-b4f6-71cb1b758814'::uuid, 52.23000, 21.01111, 'Q270'), -- Warszawa, Polska
  ('de56b4d2-cf63-4e9e-b943-f6426a79ea74'::uuid, 50.01670, 20.11670, 'Q8041163'), -- Węgrzce Wielkie, Polska
  ('1fa00dfe-f40c-4228-abeb-7e5edb61580a'::uuid, 48.20833, 16.37250, 'Q1741'), -- Wiedeń, Austria
  ('1c22d3a0-574b-4473-b96f-a91aeed3a523'::uuid, 51.22056, 18.57000, 'Q101530'), -- Wieluń, Polska
  ('e8233301-685d-4c02-a457-2edc521e3bd1'::uuid, 51.30000, 18.15000, 'Q324907'), -- Wieruszów, Polska
  ('921ef5a4-1a07-4697-aa05-15225d5182d1'::uuid, 51.25000, 21.06667, 'Q2059124'), -- Wierzbica, Polska
  ('ebdebac3-34ac-40b0-b7df-fa44b5c80f34'::uuid, 50.08250, 8.24000, 'Q1721'), -- Wiesbaden, Niemcy
  ('f1e02f79-625b-4631-8944-cd2c57064c2f'::uuid, 54.68722, 25.28000, 'Q216'), -- Wilno, Litwa
  ('e90b21a0-e7a2-4919-8732-ded2657591db'::uuid, 50.00000, 18.45000, 'Q500260'), -- Wodzisław Śląski, Polska
  ('8563d276-4c89-447c-aa71-9813db16f1cc'::uuid, 52.42306, 10.78722, 'Q3014'), -- Wolfsburg, Niemcy
  ('eed3ef15-c06c-4b85-b33a-e1a4324009f0'::uuid, 39.36111, 22.94250, 'Q200036'), -- Wolos, Grecja
  ('d7535ea4-7b39-407d-af3d-cf97a474489f'::uuid, 48.70861, 44.51472, 'Q914'), -- Wołgograd, Rosja
  ('51631218-306d-44ae-8493-015c4e59e82b'::uuid, 51.11000, 17.03250, 'Q1799'), -- Wrocław, Polska
  ('7ead2600-7df2-40dc-9fd0-6e36da1b4096'::uuid, 52.70000, 16.38333, 'Q52900'), -- Wronki, Polska
  ('2a25040d-2b6b-476f-b76b-023c4f8f4844'::uuid, 52.32500, 17.56500, 'Q52902'), -- Września, Polska
  ('1ea1f3a5-55e6-4b89-88c9-ea59cba2f5e2'::uuid, 52.91917, 22.51444, 'Q335580'), -- Wysokie Mazowieckie, Polska
  ('558713ee-fc95-479e-a0cc-4e955c9f558b'::uuid, 52.59278, 21.45840, 'Q910997'), -- Wyszków, Polska
  ('3408a3f5-996b-49e8-ab6e-6ee9a4e7dc99'::uuid, 50.30000, 18.78333, 'Q103892'), -- Zabrze, Polska
  ('290dbf83-e395-4faf-b269-e8769b9df2d8'::uuid, 52.02768, 21.03659, 'Q2403872'), -- Zalesie Górne, Polska
  ('7e044475-9bb4-4eb2-9bc7-65e074c7813e'::uuid, 50.72056, 23.25861, 'Q145972'), -- Zamość, Polska
  ('307235b9-22bd-47ab-b525-cda904831b97'::uuid, 50.60944, 18.48000, 'Q167731'), -- Zawadzkie, Polska
  ('aef194f3-ef69-41f7-bd96-b63ccd4cba37'::uuid, 50.58969, 16.81239, 'Q246693'), -- Ząbkowice Śląskie, Polska
  ('3564eca1-b9f1-47e2-8517-c70239afdc96'::uuid, 50.41667, 18.75000, 'Q168286'), -- Zbrosławice, Polska
  ('404ce2bc-b41a-4192-88ac-1ee4ed04d54f'::uuid, 51.60000, 18.93333, 'Q169237'), -- Zduńska Wola, Polska
  ('272a8252-ed97-472d-a369-33bdd660ece8'::uuid, 49.87886, 18.61420, 'Q169521'), -- Zebrzydowice, Polska
  ('8373a353-e7c1-4e8d-8d89-dc7978997dfd'::uuid, 51.46667, 19.21667, 'Q189273'), -- Zelów, Polska
  ('f02cd359-9380-4dce-b6e4-7f1fc66d95ca'::uuid, 44.20167, 17.90389, 'Q184046'), -- Zenica, Bośnia i Hercegowina
  ('f9fae217-0736-4170-937c-cca23ca1b1b6'::uuid, 51.85639, 19.40611, 'Q104407'), -- Zgierz, Polska
  ('9432f974-d64f-451a-8cb2-909c1d3046bd'::uuid, 51.93972, 15.50500, 'Q104720'), -- Zielona Góra, Polska
  ('827f23fa-9ddd-4e19-af59-f8db105213b2'::uuid, 53.36028, 17.04083, 'Q249166'), -- Złotów, Polska
  ('43d4381b-eda0-4e7d-a18e-cafd5615738b'::uuid, 47.37444, 8.54111, 'Q72'), -- Zurych, Szwajcaria
  ('ec87d3ad-7728-4e8e-ac61-4c4802d5a074'::uuid, 51.61667, 15.31667, 'Q158459'), -- Żagań, Polska
  ('77443ff4-78bc-4664-81a5-b4e0d04973c3'::uuid, 51.64194, 15.13722, 'Q148849'), -- Żary, Polska
  ('dfcc3bd0-09d2-47bc-b67e-955f402e9745'::uuid, 50.23330, 18.60000, 'Q8083272'), -- Żernica, Polska
  ('6aedc742-e690-4711-b886-13b2700bfdde'::uuid, 52.84958, 17.71992, 'Q324941'), -- Żnin, Polska
  ('7d567f63-8edd-46e9-a299-1df630e090e7'::uuid, 53.06611, 19.90894, 'Q393220'), -- Żuromin, Polska
  ('433b090a-ba6b-441f-9f0d-a89be7a91edd'::uuid, 52.05000, 20.43333, 'Q393251'), -- Żyrardów, Polska
  ('f4713f18-98d2-4d40-8f3a-c9740172067c'::uuid, 49.68333, 19.21667, 'Q373059') -- Żywiec, Polska
) AS v(id, latitude, longitude, wikidata_id)
WHERE c.id = v.id AND c.latitude IS NULL AND c.wikidata_id IS NULL;

-- Walentynowo: województwo (w bazie puste) — kujawsko-pomorskie, jak wybrana wieś.
UPDATE public."tbl_Cities" SET voivodeship = 'Kujawsko-pomorskie'
WHERE id = '3f5e5e7e-205f-4b2d-9080-ae8b7322b6e9' AND voivodeship IS NULL;

COMMIT;

-- Kontrola: ile miast ma współrzędne.
SELECT count(*) FILTER (WHERE latitude IS NOT NULL) AS with_coordinates, count(*) AS all_cities FROM public."tbl_Cities";
