# Vane Code 0.28.0

Dodano lokalną optymalizację promptów: zbędne odstępy w treści są usuwane bez zmiany bloków kodu, a do modelu trafiają kompletne najnowsze fragmenty rozmowy w kontrolowanym budżecie kontekstu. Tryb Code przesyła lekki indeks projektu zamiast przypadkowej zawartości wielu plików — agent otwiera tylko pliki potrzebne do zadania. Ogranicza to tokeny wejściowe przy zachowaniu istotnych instrukcji i bieżącego zadania.
