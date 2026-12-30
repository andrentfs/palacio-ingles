# 0063 — Temas das 264 aulas

**Status** — Implementado na branch de desenvolvimento

## Contexto

O título em inglês dificulta localizar aulas relacionadas na busca em português.

## Decisão

O Acervo e o Progresso compartilham um tema principal por aula, identificado pelo número da aula. Os focos específicos das questões da aula 1 continuam prioritários. Um tema agrupa atividades e não determina a causa de um erro.

## Consequências e validação

A CI verifica cobertura sem duplicações, busca sem acentos e agrupamento de tentativas de aulas diferentes. Ao acrescentar uma aula, incluir também seu tema.
