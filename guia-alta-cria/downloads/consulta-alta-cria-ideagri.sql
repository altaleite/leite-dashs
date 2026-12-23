select
    an.numero
  , s.nome as setor
  , an.dtnascimento as data_nascimento
  , tpn.descricao as tipo_peso
  , pn.peso as peso_ao_nascimento
  , (select grausangue from sp_calculagrausangue(an.cdanimal)) as grau_sangue
  , (par.DATA-tent.DATA) as duracao_gestacao_mae
  , pai.nome as nome_pai
  , pai.idsemen as codigo_semen_pai
  , (case 
       when pai.cdtiposemen = 1 then 'Convencional'
       when pai.cdtiposemen = 2 then 'Sexado de fêmea'
       when pai.cdtiposemen = 3 then 'Sexado de macho'
       else null end) as tipo_semen
  --, paimae.nome as nome_avo_materno
  --, paimae.idsemen as codigo_avo_materno
  , (case tps.cdtiporeproducao 
       when 1 then cast('Inseminação' as varchar(11))
       when 2 then cast('Cobertura' as varchar(9))
       when 3 then cast('TE' as varchar(2))
       else null end) as tipo_servico
  , (case
        when tps.CDTIPOREPRODUCAO = 3 then null else ((select count(*) from reproducao mp where mp.cdanimal = mae.CDANIMAL AND CDTIPOREPRODUCAO = 7 and data <= an.dtnascimento)) +
        coalesce(mae.numpartoentrada, 0) end) as ordem_parto_mae
  , tppar.descricao as tipo_parto
  --, axpar.descricao as grau_auxilio
  , (case when (numcria.cdcategoria = 1) then tc.descricao
  				when (numcria.cdcategoria = 2) then tc2.descricao else null end) as tipo_colostro
  , (case when (numcria.cdcategoria = 1) then tfc.descricao
  				when (numcria.cdcategoria = 2) then tfc2.descricao else null end) as tipo_fornecedor_colostro
  , (case when (numcria.cdcategoria = 1)
            then (case
                    when par.valorrefratometro is not null and par.qualidadecolostro is null then cast ('Refratômetro' as varchar(12))
                    when par.valorrefratometro is null and par.qualidadecolostro is not null then cast ('Colostrômetro' as varchar(13))
                    when par.valorrefratometro is not null and par.qualidadecolostro is not null then cast ('Refratômetro e Colostrômetro' as varchar(28))
                  else null end)
            when (numcria.cdcategoria = 2)
            then (case
                    when par.valorrefratometro2 is not null and par.qualidadecolostro2 is null then cast ('Refratômetro' as varchar(12))
                    when par.valorrefratometro2 is null and par.qualidadecolostro2 is not null then cast ('Colostrômetro' as varchar(13))
                    when par.valorrefratometro2 is not null and par.qualidadecolostro2 is not null then cast ('Refratômetro e Colostrômetro' as varchar(28))
                  else null end)
            else null end) as tipo_qualidade_colostro
  , (case when (numcria.cdcategoria = 1) then 
      (case
    when par.valorrefratometro is not null and par.qualidadecolostro is null then cast(par.valorrefratometro as integer)
    when par.valorrefratometro is null and par.qualidadecolostro is not null then (case par.qualidadecolostro
                                                                                    when 0 then cast('Vermelho' as varchar(8))
                                                                                    when 1 then cast('Amarelo' as varchar(7))
                                                                                    when 2 then cast('Verde' as varchar(5))
                                                                                   else null end)
    when par.valorrefratometro is not null and par.qualidadecolostro is not null then cast(par.valorrefratometro as integer) || ' | ' || (case par.qualidadecolostro
                                                                                                                        when 0 then cast('Vermelho' as varchar(8))
                                                                                                                        when 1 then cast('Amarelo' as varchar(7))
                                                                                                                        when 2 then cast('Verde' as varchar(5))
                                                                                                                       else null end) else null end)
    when (numcria.cdcategoria = 2) then
    (case
    when par.valorrefratometro2 is not null and par.qualidadecolostro2 is null then cast(par.valorrefratometro2 as integer)
    when par.valorrefratometro2 is null and par.qualidadecolostro2 is not null then (case par.qualidadecolostro2
                                                                                    when 0 then cast('Vermelho' as varchar(8))
                                                                                    when 1 then cast('Amarelo' as varchar(7))
                                                                                    when 2 then cast('Verde' as varchar(5))
                                                                                   else null end)
    when par.valorrefratometro2 is not null and par.qualidadecolostro2 is not null then cast(par.valorrefratometro2 as integer) || ' | ' || (case par.qualidadecolostro2
                                                                                                                        when 0 then cast('Vermelho' as varchar(8))
                                                                                                                        when 1 then cast('Amarelo' as varchar(7))
                                                                                                                        when 2 then cast('Verde' as varchar(5))
                                                                                                                       else null END) ELSE NULL END) ELSE NULL END) as qualidade_colostro
  , (case when (numcria.cdcategoria = 1) then par.quantidadecolostro
  				when (numcria.cdcategoria = 2) then par.quantidadecolostro2 else null end) as quantidade_colostro
  ,(case when (numcria.cdcategoria = 1) then 
   (CASE
    WHEN par.tiporefratometroanserica = 1 then 'BRIX'
    when par.tiporefratometroanserica = 2 then 'g/dL'
    ELSE NULL END)
    when (numcria.cdcategoria = 2) then 
    (CASE
    WHEN par.tiporefratometroanserica2 = 1 then 'BRIX'
    when par.tiporefratometroanserica2 = 2 then 'g/dL'
    ELSE NULL END) else null end)
    as tipo_refratometro
  , (case when (numcria.cdcategoria = 1) then par.PTSANGUINEA
     when (numcria.cdcategoria = 2) then par.PTSANGUINEA2 else null end) AS valor_gdl_brix
  , an.dtbaixa as data_baixa
  , tb.descricao as tipo_baixa
  , (case when an.dtbaixa is null then null
  	when an.dtbaixa < an.dtdesmama then cast('Baixado antes da desmama' as varchar(24))
  	when an.dtbaixa is not null and an.dtdesmama is null then cast('Baixado antes da desmama' as varchar(24))
  	when an.dtbaixa > an.dtdesmama then cast('Baixado após a desmama' as varchar(22))
  	when an.dtbaixa = an.dtdesmama then cast('Baixado na data de desmama' as varchar(26))
  	else null end) as momento_baixa
  --, mb.descricao as motivo_baixa
  , (case
    when ((an.dtdesmama - an.dtnascimento) < 31) then null
    when (p30.dtpeso > (an.dtnascimento + 30)) then p30.peso - (p30.gmd * (p30.dtpeso - (an.dtnascimento + 30)))
    when (p30.dtpeso < (an.dtnascimento + 30)) then p30.peso + (p30.gmd * ((an.dtnascimento + 30) - p30.dtpeso))
    when (p30.dtpeso = (an.dtnascimento + 30)) then p30.peso
  else null end) as peso_30_dias
  , (case
    when ((an.dtdesmama - an.dtnascimento) < 61) then null
    when (p60.dtpeso > (an.dtnascimento + 60)) then p60.peso - (p60.gmd * (p60.dtpeso - (an.dtnascimento + 60)))
    when (p60.dtpeso < (an.dtnascimento + 60)) then p60.peso + (p60.gmd * ((an.dtnascimento + 60) - p60.dtpeso))
    when (p60.dtpeso = (an.dtnascimento + 60)) then p60.peso
  else null end) as peso_60_dias
  , pdesm.peso as peso_desmama
  , (case 
    when coalesce(an.dtbaixa, '2200-12-31') <> an.dtdesmama then (an.dtdesmama - an.dtnascimento)
    else null end) as idade_desmama_dias
  , (case
    when (pia.dtpeso > priia.data) then pia.peso - (pia.gmd * (pia.dtpeso - priia.data))
    when (pia.dtpeso < priia.data) then pia.peso + (pia.gmd * (priia.data - pia.dtpeso))
    when (pia.dtpeso = priia.data) then pia.peso
  else null end) as peso_1_ia
  , (priia.data - an.dtnascimento) as idade_1_ia
  , (priiap.data - an.dtnascimento) as idade_1_ia_GP
  , (par1.data - an.dtnascimento) as idade_1_parto
  , par1.data as data_1_parto
  , p1p.peso AS peso_1_parto
  , (par2.data - an.dtnascimento) as idade_2_parto
  , par2.data as data_2_parto
  , p2p.peso peso_2_parto 
  , (par3.data - an.dtnascimento) as idade_3_parto
  , par3.data as data_3_parto
  , p3p.peso peso_3_parto
  , (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_ATE_DESMAMA
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_1
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_2
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_3
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_4
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_5
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 6, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_6
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 7, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_7
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 8, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_8
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 9, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_9
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 10, 'DIARREIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as diarreia_10
  , (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as PNEUMONIA_ATE_DESMAMA
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_1
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_2
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_3
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_4
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_5
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 6, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_6
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 7, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_7
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 8, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_8
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 9, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_9
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 10, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as pneumonia_10
  , (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'INFECCAO%UMBILICAL', 'ONFALOFLEBITE', 'INFECCAO%UMBIGO%', 'INFLAMACAO%UMBIGO%', 'UMBIGO%INFLAMADO', null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as infeccao_umbilical_ATE_DESMAMA
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'INFECCAO%UMBILICAL', 'ONFALOFLEBITE', 'INFECCAO%UMBIGO%', 'INFLAMACAO%UMBIGO%', 'UMBIGO%INFLAMADO', null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as infeccao_umbilical_1
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'INFECCAO%UMBILICAL', 'ONFALOFLEBITE', 'INFECCAO%UMBIGO%', 'INFLAMACAO%UMBIGO%', 'UMBIGO%INFLAMADO', null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as infeccao_umbilical_2
, (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_ATE_DESMAMA
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_1
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_2
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_3
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_4
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_5
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 6, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_6
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 7, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_7
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 8, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_8
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 9, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_9
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 10, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_1_10
 -- , (select count(*)
  --  from doencaanimal
   -- where cdanimal = an.cdanimal
   --   and cddoenca in (select cddoenca from doenca where ((upper(nomecompleto) like '%EMPANZINAMENTO%')
   --     or (upper(nomecompleto) like '%TIMPANISMO%')))
   --   and dtinicio between (an.dtnascimento) and (coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_ATE_DESMAMA
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_1
  --, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_2
  --, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_3
  --, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_4
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_5
  --, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 6, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_6
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 7, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_7
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 8, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_8
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 9, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_9
  --, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 10, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama - 1, '2200-12-31'))) as Grupo_2_10
  --, (select count(*)
 --   from doencaanimal
  --  where cdanimal = an.cdanimal
  --    and cddoenca in (select cddoenca from doenca where ((upper(nomecompleto) like '%DIARRÉIA%') or (upper(nomecompleto) like '%DIARREIA%')))
  --    and dtinicio between (an.dtdesmama) and (coalesce(par1.data - 1,'2200-12-31'))) as DIARReIA_DESMAMA_A_1_PARTO
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'DIARREIA', null, null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as diarreia_desmama_a_1_parto_1
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'DIARREIA', null, null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as diarreia_desmama_a_1_parto_2
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'DIARREIA', null, null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as diarreia_desmama_a_1_parto_3
--  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'DIARREIA', null, null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as diarreia_desmama_a_1_parto_4
 -- , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'DIARREIA', null, null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as diarreia_desmama_a_1_parto_5
  , (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as PNEUMONIA_DESMAMA_A_1_PARTO
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as pneumonia_desmama_a_1_parto_1
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as pneumonia_desmama_a_1_parto_2
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as pneumonia_desmama_a_1_parto_3
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as pneumonia_desmama_a_1_parto_4
  , (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'PNEUMONIA', null, null, null, null, null, null, null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as pneumonia_desmama_a_1_parto_5
, (select totalocorrencias from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_DESMAMA_A_1_PARTO
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_1
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_2
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_3
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_4
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_5
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 6, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_6
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 7, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_7
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 8, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_8
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 9, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_9
, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 10, 'TRISTEZA', 'ANAPLASMA', 'ANAPLASMOSE', 'BABESIOSE', 'BABESIA', 'PIROPLASMOSE', 'PIROPLASMA', null, null, null, coalesce(an.dtdesmama, '2200-12-31'), coalesce(par1.data - 1, '2200-12-31'))) as Grupo_1_desmama_a_1_parto_10
--, (select count(*)
--    from doencaanimal
--    where cdanimal = an.cdanimal
--      and cddoenca in (select cddoenca from doenca where ((upper(nomecompleto) like '%EMPANZINAMENTO%')
--                                                        or (upper(nomecompleto) like '%TIMPANISMO%')))
 --     and dtinicio between (an.dtdesmama) and (coalesce(par1.data - 1,'2200-12-31'))) as GRUPO_2_DESMAMA_A_1_PARTO
--, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 1, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as Grupo_2_desmama_a_1_parto_1
--, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 2, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as Grupo_2_desmama_a_1_parto_2
--, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 3, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as Grupo_2_desmama_a_1_parto_3
--, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 4, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as Grupo_2_desmama_a_1_parto_4
--, (select dataretorno from sp_retornaocorrenciadoenca_alta(an.cdanimal, 5, 'EMPANZINAMENTO', 'TIMPANISMO', null, null, null, null, null, null, null, null, an.dtdesmama, coalesce(par1.data - 1, '2200-12-31'))) as Grupo_2_desmama_a_1_parto_5
, (case
  when lac1.dtfim is not null then cast((select producaototal from sp_calculaproducaototal(lac1.cdlactacao, lac1.dtfim)) as integer)
else null end) as producao_total_1_lac
, (case
  when lac2.dtfim is not null then cast((select producaototal from sp_calculaproducaototal(lac2.cdlactacao, lac2.dtfim)) as integer)
else null end) as producao_total_2_lac
, (case
  when lac3.dtfim is not null then cast((select producaototal from sp_calculaproducaototal(lac3.cdlactacao, lac3.dtfim)) as integer)
else null end) as producao_total_3_lac
, (case
  when lac1.dtfim is not null and (lac1.dtfim - lac1.dtinicio) > 305 then cast((select producao305 from sp_producao305(lac1.cdlactacao)) as integer)
  when lac1.dtfim is not null and (lac1.dtfim - lac1.dtinicio) <= 305 then cast((select producaototal from sp_calculaproducaototal(lac1.cdlactacao, lac1.dtfim)) as integer)
else null end) as producao_305_1_lac
, (case
    when lac2.dtfim is not null and (lac2.dtfim - lac2.dtinicio) > 305 then cast((select producao305 from sp_producao305(lac2.cdlactacao)) as integer)
    when lac2.dtfim is not null and (lac2.dtfim - lac2.dtinicio) <= 305 then cast((select producaototal from sp_calculaproducaototal(lac2.cdlactacao, lac2.dtfim)) as integer)
else null end) as producao_305_2_lac
, (case
    when lac3.dtfim is not null and (lac3.dtfim - lac3.dtinicio) > 305 then cast((select producao305 from sp_producao305(lac3.cdlactacao)) as integer)
    when lac3.dtfim is not null and (lac3.dtfim - lac3.dtinicio) <= 305 then cast((select producaototal from sp_calculaproducaototal(lac3.cdlactacao, lac3.dtfim)) as integer)
else null end) as producao_305_3_lac
, (lac1.dtfim - lac1.dtinicio) as duracao_1_lac
, (lac2.dtfim - lac2.dtinicio) as duracao_2_lac
, (lac3.dtfim - lac3.dtinicio) as duracao_3_lac
from
  animal an
  left join peso pn on pn.cdpeso =
    (select first 1 re.cdpeso
    from peso re
    where re.cdanimal = an.cdanimal
      and re.dtpeso = an.dtnascimento)
  left join tipopeso tpn on tpn.cdtipopeso = pn.cdtipopeso
  left join animal pai on pai.cdanimal = an.cdpai
  left join animal mae on mae.cdanimal = an.cdmae
  left join animal paimae on paimae.cdanimal = (select cdpai from animal where cdanimal = an.cdmae)
  left join reproducao par on par.cdreproducao = coalesce(an.cdreproducao,
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdmae
      and re1.cdtiporeproducao = 7
      and re1.data = an.dtnascimento))
  LEFT JOIN reproducao tent ON tent.cdreproducao = (SELECT FIRST 1 cdreproducao
  												    FROM reproducao 
  												    WHERE cdanimal = par.cdanimal
  												    	AND DATA < par.DATA
  												   		AND cdtiporeproducao in(select cdtiporeproducao from tiporeproducao where cdtiporeproducao < 4)
  												    ORDER BY DATA DESC)	
  left join tipoparto tppar on tppar.cdtipoparto = par.cdtipoparto
  left join auxilioparto axpar on axpar.cdauxilioparto = par.cdauxilioparto
  left join tipobaixa tb on tb.cdtipobaixa = an.cdtipobaixa
  left join motivobaixa mb on mb.cdmotivobaixa = an.cdmotivobaixa
  left join peso p30 on p30.cdpeso =
    (select first 1 re.cdpeso
    from peso re
    where re.cdanimal = an.cdanimal
      and re.dtpeso between (an.dtnascimento + 15) and (an.dtnascimento + 45))
  left join peso p60 on p60.cdpeso =
    (select first 1 re.cdpeso
    from peso re
    where re.cdanimal = an.cdanimal
      and re.dtpeso between (an.dtnascimento + 46) and (an.dtnascimento + 75))
  left join peso pdesm on pdesm.cdpeso =
    (select first 1 re.cdpeso
    from peso re
    where re.cdanimal = an.cdanimal
      and re.dtpeso = an.dtdesmama)
  left join reproducao priia on priia.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao in(select cdtiporeproducao from tiporeproducao where cdtiporeproducao < 4)
    order by re1.data asc)
  left join reproducao pridigp on pridigp.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao = 4
      and re1.diagnostico = 'P'
    order by re1.data asc)
  left join reproducao priiap on priiap.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao in(select cdtiporeproducao from tiporeproducao where cdtiporeproducao < 4)
      and re1.data < pridigp.data
    order by re1.data desc)
  left join reproducao par1 on par1.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao = 7
    order by re1.data asc)
  left join reproducao par2 on par2.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao = 7
      and re1.data > par1.data
    order by re1.data asc)
  left join tipocolostro tc on tc.cdtipocolostro = par.cdtipocolostro
  left join tipofornecimentocolostro tfc on tfc.cdtipofornecimentocolostro = par.cdtipofornecimentocolostro
  left join tipocolostro tc2 on tc2.cdtipocolostro = par.cdtipocolostro2
  left join tipofornecimentocolostro tfc2 on tfc2.cdtipofornecimentocolostro = par.cdtipofornecimentocolostro2
  left join peso pia on pia.cdpeso =
    (select first 1 re.cdpeso
    from peso re
    where re.cdanimal = an.cdanimal
      and re.dtpeso between (priia.data - 30) and (priia.data + 30))
  left join peso p1p on p1p.cdpeso =
    (select first 1 re.cdpeso
     from peso re
     where re.cdanimal = an.cdanimal
       and re.dtpeso between (par1.data - 30) and (par1.data + 30))  
  left join peso p2p on p2p.cdpeso =
    (select first 1 re.cdpeso
     from peso re
     where re.cdanimal = an.cdanimal
       and re.dtpeso between (par2.data - 30) and (par2.data + 30))
   left join setor s on s.cdsetor = an.cdsetor
   left join reproducao tps on tps.cdreproducao = 
   (select first 1 cdreproducao  
   from reproducao tent 
   where cdtiporeproducao = any (select cdtiporeproducao from tiporeproducao where cdtiporeproducao < 4)
     and tent.data < (select data from reproducao par where par.cdreproducao = an.cdreproducao and an.cdreproducao is not null)
     and tent.cdanimal = par.cdanimal
   order by data desc)
   left join categoria numcria on numcria.cdcategoria =
        (case when (par.numcria = 2) then
            (case when ((select count(*) from animal re where re.cdreproducao = an.cdreproducao) = 2)
                   then (case when ((select count(*) from animal re where re.cdreproducao = an.cdreproducao and re.cdanimal > an.cdanimal) > 0)
                                then (1)
                                else (2) end)
                   else (case when (par.sexocria2 is not null)
                                then (1)
                                when (par.sexocria1 is not null)
                                then (2)
                                else (1) end) end)
            else 1 end)
   left join lactacao lac1 on lac1.cdlactacao =
    (select first 1 re2.cdlactacao
    from lactacao re2
    where re2.cdanimal = an.cdanimal
    order by re2.dtinicio asc)
  left join lactacao lac2 on lac2.cdlactacao =
    (select first 1 re2.cdlactacao
    from lactacao re2
    where re2.cdanimal = an.cdanimal
      and re2.dtinicio > lac1.dtinicio
    order by re2.dtinicio asc)
  left join lactacao lac3 on lac3.cdlactacao =
    (select first 1 re2.cdlactacao
    from lactacao re2
    where re2.cdanimal = an.cdanimal
      and re2.dtinicio > lac2.dtinicio
    order by re2.dtinicio asc)
  left join reproducao par3 on par3.cdreproducao =
    (select first 1 re1.cdreproducao
    from reproducao re1
    where re1.cdanimal = an.cdanimal
      and re1.cdtiporeproducao = 7
      and re1.data > par2.data
    order by re1.data asc)
  left join peso p3p on p3p.cdpeso =
    (select first 1 re.cdpeso
     from peso re
     where re.cdanimal = an.cdanimal
       and re.dtpeso between (par3.data - 30) and (par3.data + 30))
where
  an.animalrebanho = 1
  and an.dtnascimento = an.dtentfazenda
  and an.tipoanimal = 'A'
-- Inserir o período de nascimento dos animais. Formato AAAA-MM-DD.
  and an.dtnascimento between '2017-01-01' and '2200-01-01'
-- Retirada os machos
  and an.sexo = 'F'
-- Retirada de animais descarte
  and not exists (select * from animalperiodo where cdanimal = an.cdanimal and tipo = 3 and datafim is null)
  and s.atividadepecuaria = 'L'
order by an.numordenado