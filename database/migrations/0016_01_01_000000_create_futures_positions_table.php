<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE TYPE futures_direction AS ENUM ('LONG', 'SHORT')");
        DB::statement("CREATE TYPE futures_status AS ENUM ('OPEN', 'CLOSED', 'LIQUIDATED')");

        Schema::create('futures_positions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            
            // Foreign keys
            $table->uuid('workspace_id');
            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            
            $table->uuid('created_by_user_id');
            $table->foreign('created_by_user_id')->references('id')->on('users')->onDelete('cascade');
            
            $table->uuid('asset_id');
            $table->foreign('asset_id')->references('id')->on('assets')->onDelete('cascade');

            $table->string('direction', 10);
            $table->integer('leverage');
            $table->decimal('entry_price', 20, 8);
            $table->decimal('size', 20, 8);
            $table->decimal('margin', 20, 8);
            $table->decimal('liquidation_price', 20, 8);
            $table->decimal('realized_pnl', 20, 8)->nullable();
            $table->string('status', 20);
            
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('updated_at')->nullable();
            $table->timestamp('closed_at')->nullable();
        });

        // Cast direction and status to PostgreSQL ENUMs
        DB::statement("ALTER TABLE futures_positions ALTER COLUMN direction TYPE futures_direction USING direction::futures_direction");
        DB::statement("ALTER TABLE futures_positions ALTER COLUMN status TYPE futures_status USING status::futures_status");
        DB::statement("ALTER TABLE futures_positions ALTER COLUMN status SET DEFAULT 'OPEN'::futures_status");

        // Indexes
        Schema::table('futures_positions', function (Blueprint $table) {
            $table->index('workspace_id', 'idx_futures_workspace');
            $table->index('asset_id', 'idx_futures_asset');
            $table->index(['workspace_id', 'status'], 'idx_futures_workspace_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('futures_positions');
        DB::statement("DROP TYPE IF EXISTS futures_direction");
        DB::statement("DROP TYPE IF EXISTS futures_status");
    }
};
