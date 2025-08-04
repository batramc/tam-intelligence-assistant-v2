# TAM Intelligence Assistant v2

A next-generation, multi-agent AI system for comprehensive AWS account analysis and optimization recommendations. Built with AWS Bedrock, Strand Agents architecture, and MCP (Model Context Protocol) for scalable intelligence gathering across multiple AWS services and external data sources.

## 🚀 Features

### Multi-Agent Architecture
- **Cost Intelligence Agent**: Advanced cost analysis, optimization recommendations, and spend forecasting
- **Security Agent**: Comprehensive security posture analysis and vulnerability assessment
- **Health Agent**: AWS Health Dashboard integration and proactive issue detection
- **CUR Agent**: Cost and Usage Report analysis with detailed billing insights
- **Case Agent**: AWS Support case analysis and resolution tracking
- **Trusted Advisor Agent**: AWS Trusted Advisor recommendations and best practices compliance
- **Internet Agent**: Industry benchmarking and competitive analysis using public data sources

### Core Capabilities
- 🧠 **AI-Powered Analysis**: Uses AWS Bedrock with Claude 3 Sonnet for intelligent insights
- 🔄 **Real-time Processing**: Asynchronous agent orchestration with parallel analysis
- 📊 **Comprehensive Reporting**: Multi-dimensional analysis with actionable recommendations
- 🔌 **MCP Integration**: Extensible architecture using Model Context Protocol
- 🏗️ **Serverless Infrastructure**: Built on AWS Lambda, API Gateway, and DynamoDB
- 🌐 **Modern Web Interface**: React-based frontend with real-time updates

## 🏗️ Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Frontend      │────▶│   API Gateway    │────▶│   Lambda        │
│   (React)       │     │   (REST API)     │     │   Functions     │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                                                           │
┌─────────────────┐     ┌──────────────────┐              │
│   CloudFront    │     │   DynamoDB       │◀─────────────┘
│   (CDN)         │     │   (Storage)      │
└─────────────────┘     └──────────────────┘
                                                  
┌─────────────────────────────────────────────────────────────────┐
│                    Agent Orchestrator                           │
├─────────────────┬─────────────────┬─────────────────────────────┤
│  Cost Agent     │  Security Agent │  Health Agent               │
├─────────────────┼─────────────────┼─────────────────────────────┤
│  CUR Agent      │  Case Agent     │  Trusted Advisor Agent      │
├─────────────────┼─────────────────┼─────────────────────────────┤
│  Internet Agent │                 │                             │
└─────────────────┴─────────────────┴─────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────────┐
│                    MCP Clients                                  │
├─────────────────┬─────────────────┬─────────────────────────────┤
│  AWS MCP        │  Bedrock MCP    │  External APIs              │
│  Client         │  Client         │  Client                     │
└─────────────────┴─────────────────┴─────────────────────────────┘
```

## 🛠️ Technology Stack

- **Backend**: Node.js 18+, AWS Lambda
- **AI/ML**: AWS Bedrock (Claude 3 Sonnet)
- **Infrastructure**: AWS CDK, CloudFormation
- **Database**: DynamoDB
- **API**: API Gateway REST API
- **Frontend**: React, Modern JavaScript
- **Storage**: S3, CloudFront
- **Monitoring**: CloudWatch, X-Ray
- **Authentication**: AWS IAM

## 📋 Prerequisites

- Node.js 18+ installed
- AWS CLI configured with appropriate credentials
- AWS CDK CLI installed (`npm install -g aws-cdk`)
- Access to AWS Bedrock models in your region
- AWS account with appropriate permissions

## 🚀 Quick Start

### 1. Clone and Setup
```bash
# Clone the repository
git clone <repository-url>
cd tam-intelligence-assistant-v2

# Install dependencies
npm install
cd infrastructure
npm install
cd ..
```

### 2. Configure Environment
```bash
# Copy environment template
cp .env.example .env

# Edit configuration
vim .env
```

### 3. Deploy to AWS
```bash
# Make deployment script executable
chmod +x scripts/deploy.sh

# Deploy to development environment
./scripts/deploy.sh -e dev

# Or deploy to production
./scripts/deploy.sh -e prod
```

### 4. Access the Application
After deployment, the script will output URLs:
- **API URL**: For direct API access
- **Web URL**: For the web interface

## 📁 Project Structure

```
tam-intelligence-assistant-v2/
├── src/                          # Source code
│   ├── orchestrator/             # Main orchestrator logic
│   │   └── index.js             # Agent coordination and workflow
│   ├── agents/                   # Individual agent implementations
│   │   ├── base-agent.js        # Base agent class with common functionality
│   │   ├── cost-intelligence-agent.js
│   │   ├── security-agent.js
│   │   ├── health-agent.js
│   │   ├── cur-agent.js
│   │   ├── case-agent.js
│   │   ├── trusted-advisor-agent.js
│   │   └── internet-agent.js
│   ├── mcp-clients/             # MCP client implementations
│   │   ├── aws-mcp-client.js
│   │   └── bedrock-mcp-client.js
│   ├── utils/                   # Utility functions
│   │   ├── logger.js           # Centralized logging
│   │   ├── validation.js       # Input validation
│   │   └── response.js         # Response formatting
│   └── index.js                # Lambda entry point
├── infrastructure/              # AWS CDK infrastructure
│   ├── cdk-app.js              # CDK application entry point
│   ├── tam-intelligence-stack.js # Main infrastructure stack
│   └── package.json            # CDK dependencies
├── scripts/                    # Deployment and utility scripts
│   ├── deploy.sh              # Deployment script
│   └── destroy.sh             # Cleanup script
├── docs/                      # Documentation
│   ├── DEPLOYMENT.md          # Deployment guide
│   ├── API.md                 # API documentation
│   └── AGENTS.md              # Agent documentation
├── tests/                     # Test files
│   ├── unit/                  # Unit tests
│   └── integration/           # Integration tests
├── package.json               # Main dependencies
├── .env.example              # Environment template
└── README.md                 # This file
```

## 🔧 Configuration

### Environment Variables
```bash
# AWS Configuration
AWS_REGION=us-east-1
AWS_ACCOUNT_ID=730623626642

# Bedrock Configuration
BEDROCK_MODEL_ID=anthropic.claude-3-sonnet-20240229-v1:0
BEDROCK_REGION=us-east-1

# Application Configuration
NODE_ENV=production
LOG_LEVEL=info
ENABLE_DETAILED_LOGGING=false

# MCP Configuration
MCP_ENABLED=true
MCP_TIMEOUT=30000
```

## 📊 Agent Capabilities

### Cost Intelligence Agent
- **Cost Analysis**: Detailed spend analysis across services and time periods
- **Optimization**: Right-sizing, Reserved Instance, and Savings Plan recommendations
- **Forecasting**: Predictive cost modeling and budget variance analysis
- **Anomaly Detection**: Unusual spending pattern identification

### Security Agent
- **Posture Assessment**: Comprehensive security configuration analysis
- **Vulnerability Scanning**: Security finding aggregation and prioritization
- **Compliance**: Framework compliance checking (SOC2, PCI, HIPAA)
- **Threat Analysis**: Security incident and threat pattern analysis

### Health Agent
- **Service Health**: AWS Health Dashboard event monitoring
- **Performance**: Service performance and availability tracking
- **Maintenance**: Scheduled maintenance and impact analysis
- **Notifications**: Proactive alerting for health events

### CUR Agent
- **Billing Analysis**: Detailed Cost and Usage Report processing
- **Trend Analysis**: Historical spending pattern analysis
- **Resource Attribution**: Cost allocation and tagging analysis
- **Custom Reporting**: Flexible reporting with custom dimensions

### Case Agent
- **Support Analysis**: AWS Support case trend analysis
- **Resolution Tracking**: Case resolution patterns and timelines
- **Knowledge Mining**: Common issue identification and solutions
- **Escalation Prediction**: Predictive analysis for case escalations

### Trusted Advisor Agent
- **Best Practices**: AWS Well-Architected Framework assessment
- **Recommendations**: Trusted Advisor check analysis and prioritization
- **Compliance**: Best practice compliance scoring
- **Improvement Tracking**: Progress monitoring on recommendations

### Internet Agent
- **Industry Benchmarking**: Public cloud market analysis
- **Competitive Intelligence**: Market positioning and competitive analysis
- **Technology Trends**: Emerging technology adoption recommendations
- **Market Research**: Industry-specific insights and recommendations

## 🔌 API Documentation

### Main Endpoints

#### POST /v2/analyze
Trigger comprehensive analysis across all agents.

**Request:**
```json
{
  "accountId": "123456789012",
  "query": "Analyze my AWS account for cost optimization opportunities",
  "analysisType": "comprehensive",
  "agents": ["cost", "security", "trusted-advisor"],
  "context": {
    "timeframe": "30d",
    "includeRecommendations": true
  }
}
```

**Response:**
```json
{
  "conversationId": "uuid",
  "status": "completed",
  "results": {
    "summary": {
      "totalInsights": 15,
      "criticalIssues": 3,
      "recommendations": 8,
      "potentialSavings": "$12,450/month"
    },
    "agentResults": [
      {
        "agentName": "CostIntelligenceAgent",
        "insights": [...],
        "recommendations": [...],
        "confidence": 0.94
      }
    ]
  }
}
```

### Additional Endpoints
- `GET /v2/health` - Health check
- `GET /v2/conversations` - List conversations
- `POST /v2/conversations` - Create conversation
- `GET /v2/conversations/{id}` - Get conversation details
- `GET /v2/analytics` - Usage analytics

## 🧪 Testing

### Run Tests
```bash
# Unit tests
npm run test:unit

# Integration tests
npm run test:integration

# All tests
npm test
```

### Local Development
```bash
# Start local development server
npm run dev

# Run with debugging
npm run dev:debug
```

## 📈 Monitoring and Observability

### CloudWatch Metrics
- Agent execution times
- API response times
- Error rates and patterns
- Cost analysis accuracy

### Logging
- Structured JSON logging
- Distributed tracing with X-Ray
- Agent-specific log streams
- Performance profiling

### Dashboards
- Operational dashboard in CloudWatch
- Custom metrics and alarms
- Usage analytics and trends

## 🔒 Security Considerations

- **IAM Roles**: Least privilege access for Lambda functions
- **VPC**: Optional VPC deployment for enhanced security
- **Encryption**: Data encryption at rest and in transit
- **API Security**: IAM authentication for API endpoints
- **Audit Logging**: Comprehensive audit trail

## 🚀 Deployment Options

### Development Environment
```bash
./scripts/deploy.sh -e dev
```

### Production Environment
```bash
./scripts/deploy.sh -e prod
```

### Custom Configuration
```bash
./scripts/deploy.sh -e prod -a 123456789012 -r us-west-2
```

## 📝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Support

For support and questions:
- Create an issue in the repository
- Contact the development team
- Check the documentation in the `/docs` folder

## 🔮 Roadmap

### Version 2.1 (Q2 2025)
- Enhanced ML-based anomaly detection
- Custom agent development framework
- Advanced visualization dashboard
- Multi-account organization support

### Version 2.2 (Q3 2025)
- Real-time streaming analytics
- Integration with external ITSM tools
- Advanced forecasting models
- Mobile application support

### Version 3.0 (Q4 2025)
- Autonomous remediation capabilities
- Advanced AI-driven insights
- Third-party cloud provider support
- Enterprise SSO integration

---

**Built with ❤️ for AWS Technical Account Management**
