package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os/exec"
)

type Response struct {
	Status  string      `json:"status"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(Response{Status: "ok", Message: "Instagram Story Builder Backend Core (Go)"})
	})

	http.HandleFunc("/ai", func(w http.ResponseWriter, r *http.Request) {
		text := r.URL.Query().Get("text")
		out, err := exec.Command("python3", "backend/python/ai.py", text).Output()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(out)
	})

	http.HandleFunc("/assets", func(w http.ResponseWriter, r *http.Request) {
		assetType := r.URL.Query().Get("type")
		out, err := exec.Command("ruby", "backend/ruby/assets.rb", assetType).Output()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(out)
	})

	http.HandleFunc("/logic", func(w http.ResponseWriter, r *http.Request) {
		input := r.URL.Query().Get("input")
		out, err := exec.Command("lua", "backend/lua/logic.lua", input).Output()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(out)
	})

	fmt.Println("Backend Core listening on http://localhost:8080...")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
