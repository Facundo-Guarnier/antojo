-- Catálogo piloto de Antojo. Generado por tools/catalogo/generar-sql.mjs: no editar a mano.
-- Valores por 100 g de USDA FoodData Central (CC0). Ver docs/catalogo.md.
-- Requiere el esquema antojo. Se puede correr más de una vez.

insert into antojo.alimentos as a
  (id, dueno, nombre, sinonimos, estado, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg, origen, origen_codigo, revision)
values
  ('37d2c149-be37-59fb-9651-1340b3f99278', NULL, 'Arroz blanco, crudo', array['arroz seco', 'arroz largo fino']::text[], 'crudo', 365, 7.13, 80, 0.66, 1.3, 5, 28, 0.8, 'usda_sr', '169756', 'sin_revisar'),
  ('6f576682-9f96-56fd-8b88-7ec8bdecc32d', NULL, 'Arroz blanco, cocido', array['arroz hervido']::text[], 'cocido', 130, 2.69, 28.2, 0.28, 0.4, 1, 10, 0.2, 'usda_sr', '169757', 'sin_revisar'),
  ('5ada4285-409f-5569-a7dc-b7f656aa342a', NULL, 'Fideos secos, crudos', array['pasta seca', 'tallarines secos', 'tirabuzones', 'coditos']::text[], 'crudo', 371, 13, 74.7, 1.51, 3.2, 6, 21, 3.3, 'usda_sr', '169736', 'sin_revisar'),
  ('81ea7f73-e0c4-5020-ba91-00ae9ed34f2b', NULL, 'Fideos, cocidos', array['pasta', 'tallarines', 'spaghetti', 'tirabuzones']::text[], 'cocido', 158, 5.8, 30.9, 0.93, 1.8, 1, 7, 1.28, 'usda_sr', '169737', 'sin_revisar'),
  ('5f92eee5-37d1-5803-a997-366916c3eea2', NULL, 'Lentejas, cocidas', array['lenteja']::text[], 'cocido', 116, 9.02, 20.1, 0.38, 7.9, 2, 19, 3.33, 'usda_sr', '172421', 'sin_revisar'),
  ('f71e7952-a4fa-550d-8c1b-4a7346017518', NULL, 'Papa hervida, sin piel', array['papa', 'patata']::text[], 'cocido', 86, 1.71, 20, 0.1, 1.8, 5, 8, 0.31, 'usda_sr', '170440', 'sin_revisar'),
  ('c6f027ac-e508-526e-be24-02a46e2a89d1', NULL, 'Pan francés', array['pan', 'mignon', 'miñón', 'flauta', 'baguette']::text[], 'listo', 272, 10.8, 51.9, 2.42, 2.2, 602, 52, 3.91, 'usda_sr', '172675', 'sin_revisar'),
  ('edbfb936-b238-579c-8f43-cb8419ae8f2a', NULL, 'Carne vacuna magra (nalga), cruda', array['nalga', 'bola de lomo', 'bife magro', 'ternera']::text[], 'crudo', 166, 22.1, 0, 7.93, 0, 60, 21, 1.85, 'usda_sr', '169529', 'sin_revisar'),
  ('2e22ef59-30c2-55d6-9dc8-2a1cd278bef7', NULL, 'Carne vacuna magra (nalga), a la plancha', array['bife', 'churrasco', 'carne asada magra']::text[], 'cocido', 204, 30.7, 0, 9, 0, 41, 7, 2.53, 'usda_sr', '169531', 'sin_revisar'),
  ('538efe3d-6e89-59e9-842a-8c60888c57f4', NULL, 'Milanesa de carne, frita', array['milanesa', 'mila', 'milanesa de ternera', 'milanesa de nalga']::text[], 'listo', 238, 27.3, 9.91, 9.18, 0.3, 454, 39, 1.64, 'usda_sr', '173819', 'sin_revisar'),
  ('3ed2274c-9e0f-5b9b-bcc0-1900425cb01d', NULL, 'Pechuga de pollo, cocida sin piel', array['pollo', 'suprema', 'pechuga']::text[], 'cocido', 165, 31, 0, 3.57, 0, 74, 15, 1.04, 'usda_sr', '171477', 'sin_revisar'),
  ('01b1e84b-220e-598f-943c-6a8d943ba2c0', NULL, 'Huevo duro', array['huevo', 'huevo hervido']::text[], 'cocido', 155, 12.6, 1.12, 10.6, 0, 124, 50, 1.19, 'usda_sr', '173424', 'sin_revisar'),
  ('3e313a94-3640-5f77-a6bf-e97c768e6cef', NULL, 'Leche entera', array['leche']::text[], 'listo', 61, 3.15, 4.8, 3.25, 0, 43, 113, 0.03, 'usda_sr', '171265', 'sin_revisar'),
  ('af50e537-426f-5380-b0ce-d9ebea7549ba', NULL, 'Yogur natural entero', array['yogur', 'yogurt']::text[], 'listo', 61, 3.47, 4.66, 3.25, 0, 46, 121, 0.05, 'usda_sr', '171284', 'sin_revisar'),
  ('6d2c920f-d55b-5257-b77d-18861b31a77a', NULL, 'Queso cremoso', array['queso', 'cremoso', 'queso fresco', 'muzzarella en barra']::text[], 'listo', 299, 22.2, 2.4, 22.1, 0, 486, 505, 0.44, 'usda_sr', '170845', 'sin_revisar'),
  ('7f1c6f87-36b3-5444-9f93-a3326c2f8177', NULL, 'Manteca', array['manteca sin sal', 'mantequilla']::text[], 'listo', 717, 0.85, 0.06, 81.1, 0, 11, 24, 0.02, 'usda_sr', '173430', 'sin_revisar'),
  ('c69f036b-05f4-51d9-8f86-f9cc9e9a1c66', NULL, 'Aceite de girasol', array['aceite']::text[], 'listo', 884, 0, 0, 100, 0, 0, 0, 0, 'usda_sr', '171025', 'sin_revisar'),
  ('9c33918b-549f-59c5-8156-77b6a6b6424d', NULL, 'Azúcar', array['azucar blanca']::text[], 'listo', 387, 0, 100, 0, 0, 1, 1, 0.05, 'usda_sr', '169655', 'sin_revisar'),
  ('dd92c420-e5a8-5d38-bbf8-834cc415c453', NULL, 'Tomate', array['tomate redondo', 'tomate perita']::text[], 'crudo', 18, 0.88, 3.89, 0.2, 1.2, 5, 10, 0.27, 'usda_sr', '170457', 'sin_revisar'),
  ('1ff19907-bada-5f91-9026-5e3ff4a20300', NULL, 'Banana', array['plátano']::text[], 'crudo', 89, 1.09, 22.8, 0.33, 2.6, 1, 5, 0.26, 'usda_sr', '173944', 'sin_revisar'),
  ('e1afb629-aac6-5496-b187-ab3e0338f4a7', NULL, 'Manzana', array['manzana roja', 'manzana verde']::text[], 'crudo', 52, 0.26, 13.8, 0.17, 2.4, 1, 6, 0.12, 'usda_sr', '171688', 'sin_revisar'),
  ('913dbf16-c017-509b-b4f9-c16b847a5a6e', NULL, 'Naranja', '{}'::text[], 'crudo', 47, 0.94, 11.8, 0.12, 2.4, 0, 40, 0.1, 'usda_sr', '169097', 'sin_revisar'),
  ('3b28a808-2200-53e1-9769-1e2d3609b3f7', NULL, 'Café solo, sin azúcar', array['café', 'cafe negro', 'café de filtro']::text[], 'listo', 1, 0.12, 0, 0.02, 0, 2, 2, 0.01, 'usda_fndds', '2710375', 'sin_revisar'),
  ('ef75b14d-705a-5be1-aa63-118f37b78a48', NULL, 'Mate o infusión de hierbas, sin azúcar', array['mate', 'mate cocido', 'té', 'tisana', 'infusión']::text[], 'listo', 1, 0, 0.2, 0, 0, 1, 2, 0.08, 'usda_fndds', '2710502', 'sin_revisar'),
  ('57b7813c-a481-5d2f-bdcf-2f03e0750b9b', NULL, 'Galletitas de agua', array['galletitas', 'criollitas', 'crackers']::text[], 'listo', 418, 9.46, 74, 8.64, 2.8, 941, 19, 5.57, 'usda_sr', '172746', 'sin_revisar'),
  ('678945ac-6e17-5116-bf50-b4f3d5470c78', NULL, 'Empanada de carne', array['empanada']::text[], 'listo', 333, 12.1, 27.4, 19.2, 1.6, 459, 50, 2.04, 'usda_fndds', '2708711', 'sin_revisar'),
  ('7a4f93a0-6e0f-57fa-9be9-97bd7a9124d2', NULL, 'Pizza de muzzarella', array['pizza', 'muzza']::text[], 'listo', 266, 11.4, 33.3, 9.69, 2.3, 540, 188, 2.48, 'usda_fndds', '2708616', 'sin_revisar'),
  ('92f0f887-0edc-54bc-859d-f5863f0edefc', NULL, 'Cerveza', array['birra', 'porrón']::text[], 'listo', 43, 0.46, 3.55, 0, 0, 4, 4, 0.02, 'usda_sr', '168746', 'sin_revisar'),
  ('0d11989a-6111-516d-981d-c1590e26946c', NULL, 'Vino tinto', array['vino', 'tinto']::text[], 'listo', 85, 0.07, 2.61, 0, 0, 4, 8, 0.46, 'usda_sr', '173190', 'sin_revisar'),
  ('86c3a4d1-b803-50a2-88a7-8806a00cb19c', NULL, 'Gaseosa cola', array['gaseosa', 'coca', 'cola']::text[], 'listo', 42, 0, 10.4, 0.25, 0, 3, 1, 0.02, 'usda_sr', '174852', 'sin_revisar')
on conflict (origen, origen_codigo, nombre) where dueno is null
do update set
  sinonimos = excluded.sinonimos,
  estado = excluded.estado,
  kcal = excluded.kcal,
  proteinas_g = excluded.proteinas_g,
  carbohidratos_g = excluded.carbohidratos_g,
  grasas_g = excluded.grasas_g,
  fibra_g = excluded.fibra_g,
  sodio_mg = excluded.sodio_mg,
  calcio_mg = excluded.calcio_mg,
  hierro_mg = excluded.hierro_mg,
  revision = case
    when (a.kcal, a.proteinas_g, a.carbohidratos_g, a.grasas_g, a.fibra_g, a.sodio_mg, a.calcio_mg, a.hierro_mg)
      is distinct from (excluded.kcal, excluded.proteinas_g, excluded.carbohidratos_g, excluded.grasas_g, excluded.fibra_g, excluded.sodio_mg, excluded.calcio_mg, excluded.hierro_mg)
    then 'sin_revisar'
    else a.revision
  end
where (a.sinonimos, a.estado, a.kcal, a.proteinas_g, a.carbohidratos_g, a.grasas_g, a.fibra_g, a.sodio_mg, a.calcio_mg, a.hierro_mg)
  is distinct from (excluded.sinonimos, excluded.estado, excluded.kcal, excluded.proteinas_g, excluded.carbohidratos_g, excluded.grasas_g, excluded.fibra_g, excluded.sodio_mg, excluded.calcio_mg, excluded.hierro_mg);

update antojo.porciones
set predeterminada = false
where predeterminada
  and id in (
    'cb17de22-6b05-55a4-90bf-b515b03aa5df',
    '5316a9de-22ed-5e90-b4fa-5542d6639d67',
    'd0d27916-d75f-56d8-a6ff-cd77f1ee2c9b',
    'fbaf4c34-74f5-5ce8-ac42-3d8dffb6f5b2',
    'e39930cc-f29c-55c7-b8f7-c3305b9a8d7b',
    '5960b9e1-ff61-577d-bf7c-2914cb144b99',
    '4f905d53-5263-540f-b738-b32cbe77648e',
    '80de18a4-223c-50f2-9741-f3c70438a350',
    'aa3649bb-7ce2-5238-a20a-6d0854c90670',
    'a3d9c34f-1c36-5dc4-b6a9-23ff3020217b',
    'ead74013-c544-529a-a0a4-1e5c69233a3c',
    '71ebb772-8a45-54ff-a0b6-6a9211ab21f5',
    '766a265e-9f81-5430-b640-ed7cef85c4f6',
    '99241759-d618-5b45-9daf-877040ffe57c',
    '13a2064d-6b9d-5851-8e8d-48e7b75a1938',
    '45ba0b7c-3147-52e3-a2b1-a7af3591ac62',
    'd7bb0847-e6e7-56ba-8cde-f95837336a72',
    '74646522-d61e-55d2-b96b-787b13cb7c46',
    'dcd1ff0f-5cc5-5020-b58f-030ff8eba0f2',
    '965c9bb8-0f51-508d-a6fc-3b0c4933aced'
  );

insert into antojo.porciones as p
  (id, alimento_id, nombre, gramos, orden, predeterminada)
values
  ('61920dfb-d224-5336-bf40-3674429a5e19', '37d2c149-be37-59fb-9651-1340b3f99278', 'porción', 70, 0, true),
  ('cb17de22-6b05-55a4-90bf-b515b03aa5df', '37d2c149-be37-59fb-9651-1340b3f99278', 'taza', 185, 1, false),
  ('c9bac980-12bf-5484-8dec-d462132661c7', '6f576682-9f96-56fd-8b88-7ec8bdecc32d', 'taza', 158, 0, true),
  ('5316a9de-22ed-5e90-b4fa-5542d6639d67', '6f576682-9f96-56fd-8b88-7ec8bdecc32d', 'plato', 250, 1, false),
  ('c0db6708-310a-53c9-8745-b246d4183fb9', '5ada4285-409f-5569-a7dc-b7f656aa342a', 'porción', 80, 0, true),
  ('d0d27916-d75f-56d8-a6ff-cd77f1ee2c9b', '5ada4285-409f-5569-a7dc-b7f656aa342a', 'taza de coditos', 122, 1, false),
  ('b9359884-1e01-5ca5-8f02-737b972402ab', '81ea7f73-e0c4-5020-ba91-00ae9ed34f2b', 'plato', 220, 0, true),
  ('fbaf4c34-74f5-5ce8-ac42-3d8dffb6f5b2', '81ea7f73-e0c4-5020-ba91-00ae9ed34f2b', 'taza', 124, 1, false),
  ('8f8430e6-b92d-5acb-9e05-e3f6180cdd6c', '5f92eee5-37d1-5803-a997-366916c3eea2', 'taza', 198, 0, true),
  ('e39930cc-f29c-55c7-b8f7-c3305b9a8d7b', '5f92eee5-37d1-5803-a997-366916c3eea2', 'cucharada', 12.3, 1, false),
  ('5d545bd5-bb9d-59b8-a847-3749fc2d2eb7', 'f71e7952-a4fa-550d-8c1b-4a7346017518', 'unidad mediana', 167, 0, true),
  ('5960b9e1-ff61-577d-bf7c-2914cb144b99', 'f71e7952-a4fa-550d-8c1b-4a7346017518', 'media taza', 78, 1, false),
  ('232c753b-df99-5fe3-a24d-638a2ea0d0dd', 'c6f027ac-e508-526e-be24-02a46e2a89d1', 'miñón', 50, 0, true),
  ('4f905d53-5263-540f-b738-b32cbe77648e', 'c6f027ac-e508-526e-be24-02a46e2a89d1', 'rodaja', 30, 1, false),
  ('814b51bd-3b26-53c9-b664-ff6f4f528c23', 'edbfb936-b238-579c-8f43-cb8419ae8f2a', 'bife', 150, 0, true),
  ('3f6fe9a6-e17b-557b-9b6c-d125e633f352', '2e22ef59-30c2-55d6-9dc8-2a1cd278bef7', 'bife', 110, 0, true),
  ('df036c76-62cc-5590-9371-3f45570ff964', '538efe3d-6e89-59e9-842a-8c60888c57f4', 'unidad', 120, 0, true),
  ('c46cc4ad-1685-5eaa-aa5f-698455f336e0', '3ed2274c-9e0f-5b9b-bcc0-1900425cb01d', 'media pechuga', 86, 0, true),
  ('80de18a4-223c-50f2-9741-f3c70438a350', '3ed2274c-9e0f-5b9b-bcc0-1900425cb01d', 'taza en cubos', 140, 1, false),
  ('9051cdc3-d7ab-5864-8fc0-47cb4a0f5c39', '01b1e84b-220e-598f-943c-6a8d943ba2c0', 'unidad', 50, 0, true),
  ('29433529-6ee7-5e6d-a652-ca42d44f9f3f', '3e313a94-3640-5f77-a6bf-e97c768e6cef', 'vaso', 206, 0, true),
  ('aa3649bb-7ce2-5238-a20a-6d0854c90670', '3e313a94-3640-5f77-a6bf-e97c768e6cef', 'taza', 244, 1, false),
  ('1497e342-b288-58d5-9187-09ead299eed8', 'af50e537-426f-5380-b0ce-d9ebea7549ba', 'pote', 190, 0, true),
  ('a3d9c34f-1c36-5dc4-b6a9-23ff3020217b', 'af50e537-426f-5380-b0ce-d9ebea7549ba', 'taza', 245, 1, false),
  ('b2a71c48-030c-50ea-8439-c12cbcc2a78c', '6d2c920f-d55b-5257-b77d-18861b31a77a', 'porción', 30, 0, true),
  ('9a2e1c75-1113-5929-a81b-74ac43bed1a4', '7f1c6f87-36b3-5444-9f93-a3326c2f8177', 'porción individual', 5, 0, true),
  ('ead74013-c544-529a-a0a4-1e5c69233a3c', '7f1c6f87-36b3-5444-9f93-a3326c2f8177', 'cucharada', 14.2, 1, false),
  ('2813f3ca-3ca4-504c-8265-f01cb7fee601', 'c69f036b-05f4-51d9-8f86-f9cc9e9a1c66', 'cucharada', 13.6, 0, true),
  ('71ebb772-8a45-54ff-a0b6-6a9211ab21f5', 'c69f036b-05f4-51d9-8f86-f9cc9e9a1c66', 'cucharadita', 4.5, 1, false),
  ('31667293-ed48-536c-8141-4e7995ad07a1', '9c33918b-549f-59c5-8156-77b6a6b6424d', 'cucharadita', 4.2, 0, true),
  ('766a265e-9f81-5430-b640-ed7cef85c4f6', '9c33918b-549f-59c5-8156-77b6a6b6424d', 'taza', 200, 1, false),
  ('00dc49b9-d0ca-57d7-b31b-7fb918c18ffb', 'dd92c420-e5a8-5d38-bbf8-834cc415c453', 'unidad', 123, 0, true),
  ('99241759-d618-5b45-9daf-877040ffe57c', 'dd92c420-e5a8-5d38-bbf8-834cc415c453', 'rodaja', 20, 1, false),
  ('a81b84ce-d0cb-509a-885f-1e1d8a831f96', '1ff19907-bada-5f91-9026-5e3ff4a20300', 'unidad', 118, 0, true),
  ('db6e489d-e8e2-5c41-86c0-b94fb8c6d8a8', 'e1afb629-aac6-5496-b187-ab3e0338f4a7', 'unidad', 182, 0, true),
  ('5c10b9ec-8ed3-50dc-8e3d-f34bc857240a', '913dbf16-c017-509b-b4f9-c16b847a5a6e', 'unidad', 131, 0, true),
  ('88979a41-8058-5e25-8d3a-30bc88345088', '3b28a808-2200-53e1-9769-1e2d3609b3f7', 'taza', 240, 0, true),
  ('13a2064d-6b9d-5851-8e8d-48e7b75a1938', '3b28a808-2200-53e1-9769-1e2d3609b3f7', 'pocillo', 70, 1, false),
  ('bfc422ac-0d0d-541c-ac8c-1adadac2902a', 'ef75b14d-705a-5be1-aa63-118f37b78a48', 'taza', 240, 0, true),
  ('b26aa32b-068d-5be0-8da8-bc3c1507aa1b', '57b7813c-a481-5d2f-bdcf-2f03e0750b9b', 'unidad', 7, 0, true),
  ('45ba0b7c-3147-52e3-a2b1-a7af3591ac62', '57b7813c-a481-5d2f-bdcf-2f03e0750b9b', 'cinco cuadradas chicas', 15, 1, false),
  ('61cb8ee5-c727-58a8-9517-8707e9d83105', '678945ac-6e17-5116-bf50-b4f3d5470c78', 'unidad', 100, 0, true),
  ('d7bb0847-e6e7-56ba-8cde-f95837336a72', '678945ac-6e17-5116-bf50-b4f3d5470c78', 'unidad grande', 130, 1, false),
  ('904bc73e-135e-5a5b-adc4-b4b0c50ded20', '7a4f93a0-6e0f-57fa-9be9-97bd7a9124d2', 'porción', 130, 0, true),
  ('74646522-d61e-55d2-b96b-787b13cb7c46', '7a4f93a0-6e0f-57fa-9be9-97bd7a9124d2', 'porción fina', 86, 1, false),
  ('fe7df34f-2a40-53d0-a388-3f8bb3d6136f', '92f0f887-0edc-54bc-859d-f5863f0edefc', 'lata de 473 ml', 476, 0, true),
  ('dcd1ff0f-5cc5-5020-b58f-030ff8eba0f2', '92f0f887-0edc-54bc-859d-f5863f0edefc', 'vaso', 250, 1, false),
  ('f1adafef-42e6-545c-b39c-05693a3a9ffc', '0d11989a-6111-516d-981d-c1590e26946c', 'copa', 147, 0, true),
  ('7c9051f8-be8a-52cf-b1ed-460f68eeac95', '86c3a4d1-b803-50a2-88a7-8806a00cb19c', 'vaso', 208, 0, true),
  ('965c9bb8-0f51-508d-a6fc-3b0c4933aced', '86c3a4d1-b803-50a2-88a7-8806a00cb19c', 'lata', 370, 1, false)
on conflict (id) do update set
  gramos = excluded.gramos,
  orden = excluded.orden,
  predeterminada = excluded.predeterminada
where (p.gramos, p.orden, p.predeterminada)
  is distinct from (excluded.gramos, excluded.orden, excluded.predeterminada);
