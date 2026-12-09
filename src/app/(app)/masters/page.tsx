
"use client";

import { useState } from "react";

export default function MastersPage() {
  const [materialCode, setMaterialCode] = useState("");
  const [materialName, setMaterialName] = useState("");
  const [destination, setDestination] = useState("");

  const [materialMessage, setMaterialMessage] = useState("");
  const [destinationMessage, setDestinationMessage] = useState("");

  const [materialLoading, setMaterialLoading] = useState(false);
  const [destinationLoading, setDestinationLoading] = useState(false);

  async function addMaterial() {
    setMaterialMessage("");

    if (!materialCode.trim() || !materialName.trim()) {
      setMaterialMessage("Enter material code and material name");
      return;
    }

    setMaterialLoading(true);

    try {
      const response = await fetch("/api/bag-counter/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialCode,
          materialName,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMaterialMessage(data.message || "Unable to add material");
        return;
      }

      setMaterialMessage(data.message);
      setMaterialCode("");
      setMaterialName("");
    } catch {
      setMaterialMessage("Something went wrong");
    } finally {
      setMaterialLoading(false);
    }
  }

  async function addDestination() {
    setDestinationMessage("");

    if (!destination.trim()) {
      setDestinationMessage("Enter destination name");
      return;
    }

    setDestinationLoading(true);

    try {
      const response = await fetch("/api/bag-counter/destinations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination }),
      });

      const data = await response.json();

      if (!response.ok) {
        setDestinationMessage(data.message || "Unable to add destination");
        return;
      }

      setDestinationMessage(data.message);
      setDestination("");
    } catch {
      setDestinationMessage("Something went wrong");
    } finally {
      setDestinationLoading(false);
    }
  }

  return (
    <div className="space-y-5 p-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Masters
      </h1>

      <div className="max-w-3xl space-y-5">

        {/* Add Material */}
        <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-800">
            Add Material
          </h2>

          <div className="space-y-3">
            <input
              type="text"
              value={materialCode}
              onChange={(e) => setMaterialCode(e.target.value)}
              placeholder="Enter material code"
              className="w-full rounded-md border text-gray-600 border-gray-450 px-3 py-2 outline-none focus:border-[#694389] focus:ring-1 focus:ring-[#694389]"
            />

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={materialName}
                onChange={(e) => setMaterialName(e.target.value)}
                placeholder="Enter material name"
                className="min-w-0 flex-1 rounded-md border text-gray-600 border-gray-450 px-3 py-2 outline-none focus:border-[#694389] focus:ring-1 focus:ring-[#694389]"
              />

              <button
                type="button"
                onClick={addMaterial}
                disabled={materialLoading}
                className="whitespace-nowrap rounded-md bg-[#694389] px-6 py-2 font-medium text-white transition hover:bg-[#583572] disabled:opacity-50"
              >
                {materialLoading ? "Adding..." : "Add Material"}
              </button>
            </div>
          </div>

          {materialMessage && (
            <p className="mt-3 text-sm text-gray-700">
              {materialMessage}
            </p>
          )}
        </div>

        {/* Add Destination */}
        <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-800">
            Add Destination
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Enter destination name"
              className="min-w-0 flex-1 rounded-md border text-gray-600 border-gray-450 px-3 py-2 outline-none focus:border-[#694389] focus:ring-1 focus:ring-[#694389]"
            />

            <button
              type="button"
              onClick={addDestination}
              disabled={destinationLoading}
              className="whitespace-nowrap rounded-md bg-[#694389] px-6 py-2 font-medium text-white transition hover:bg-[#583572] disabled:opacity-50"
            >
              {destinationLoading ? "Adding..." : "Add Destination"}
            </button>
          </div>

          {destinationMessage && (
            <p className="mt-3 text-sm text-gray-700">
              {destinationMessage}
            </p>
          )}
        </div>

      </div>
    </div>
  );
}
