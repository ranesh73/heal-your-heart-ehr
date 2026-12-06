import React, { useState, useEffect } from "react";
import { api } from "../api";
import { InventoryListTab } from "./InventoryListTab";
import { SupplierTab } from "./SupplierTab";
import { CategoryTab } from "./CategoryTab";
import { ReportsTab } from "./ReportsTab";
import { CategoryModal } from "./CategoryModal";
import { SupplierModal } from "./SupplierModal";

export function InventoryPage() {
  const [activeTab, setActiveTab] = useState<"inventory" | "supplier" | "category" | "reports">("inventory");

  // Shared categories & suppliers state for auto-refresh
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(true);

  // Global modals
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showSupplierModal, setShowSupplierModal] = useState(false);

  const fetchLookups = async () => {
    try {
      const [cats, sups] = await Promise.all([
        api<any[]>("/inventory/categories"),
        api<any[]>("/inventory/suppliers"),
      ]);
      setCategories(cats || []);
      setSuppliers(sups || []);
    } catch (err) {
      console.error("Failed to load inventory lookup data:", err);
    } finally {
      setLoadingLookups(false);
    }
  };

  useEffect(() => {
    fetchLookups();
  }, []);

  const tabs: Array<{ id: "inventory" | "supplier" | "category" | "reports"; label: string }> = [
    { id: "inventory", label: "Inventory" },
    { id: "supplier", label: "Suppliers" },
    { id: "category", label: "Categories" },
    { id: "reports", label: "Reports" },
  ];

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "20px 24px" }}>
      {/* Page Title */}
      <div style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0, fontSize: 21, fontWeight: 600, color: "#0f172a", letterSpacing: 0 }}>
          Medical inventory &amp; supplies
        </h1>
      </div>

      {/* Horizontal Tabs */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid #e2e8f0",
          marginBottom: 16,
          gap: 24,
        }}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "10px 2px",
                border: "none",
                borderBottom: isActive ? "2px solid #0B6E75" : "2px solid transparent",
                marginBottom: -1,
                background: "none",
                color: isActive ? "#0B6E75" : "#64748b",
                fontWeight: isActive ? 600 : 500,
                fontSize: 13.5,
                cursor: "pointer",
                transition: "color 0.12s ease",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {activeTab === "inventory" && (
        <InventoryListTab
          categories={categories}
          suppliers={suppliers}
          onOpenCategoryModal={() => setShowCategoryModal(true)}
          onOpenSupplierModal={() => setShowSupplierModal(true)}
        />
      )}

      {activeTab === "supplier" && (
        <SupplierTab
          suppliers={suppliers}
          loading={loadingLookups}
          onRefresh={fetchLookups}
          onOpenSupplierModal={() => setShowSupplierModal(true)}
        />
      )}

      {activeTab === "category" && (
        <CategoryTab
          categories={categories}
          loading={loadingLookups}
          onRefresh={fetchLookups}
          onOpenCategoryModal={() => setShowCategoryModal(true)}
        />
      )}

      {activeTab === "reports" && <ReportsTab />}

      {/* Global Modals for Quick Creation */}
      {showCategoryModal && (
        <CategoryModal
          onClose={() => setShowCategoryModal(false)}
          onSuccess={() => {
            setShowCategoryModal(false);
            fetchLookups();
          }}
        />
      )}

      {showSupplierModal && (
        <SupplierModal
          onClose={() => setShowSupplierModal(false)}
          onSuccess={() => {
            setShowSupplierModal(false);
            fetchLookups();
          }}
        />
      )}
    </div>
  );
}

