# Vane Code 0.29.0

Instrukcja trybu Code prowadzi agenta przez cały cel: od planu, przez kolejne zmiany, aż po testy lub kompilację. Agent ma kontynuować bez czekania na potwierdzenie i kończyć dopiero po wykonaniu zadania albo wskazaniu konkretnej blokady.

Zadania OpenCode Build korzystają z odnawianego limitu bezczynności zamiast stałego limitu całego przebiegu. Zdarzenia CLI odnawiają limit; Build ma 30 minut, a planowanie 5 minut. Ręczne zatrzymanie generowania pozostaje dostępne. Wydanie zawiera również optymalizację promptów i indeksowanie projektu z 0.28.0.
